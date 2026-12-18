using Microsoft.AspNetCore.DataProtection;
using System.Net.Mail;
using System.Security.Cryptography;
using static Database;

public record DeliverySettings(long Version, string Host, int Port, string SenderName, string SenderEmail,
    string ApplicationUrl, bool HasUsername, bool HasPassword, bool HasDefault);
public record SettingEdit(string Key, string Value);

public sealed partial class AdminStore
{
    IDataProtector Protector(string field) => protection.CreateProtector("EntityHub.security-email.v1", field);

    public async Task<DeliverySettings> Delivery()
    {
        await using var reader = await Sql(db, """
            SELECT version,smtp_host,smtp_port,sender_name,sender_email,application_url,
                smtp_user<>'',smtp_secret<>'',reset_secret<>'' FROM security_email_settings
            """).ExecuteReaderAsync();
        if (!await reader.ReadAsync()) throw new InvalidOperationException("Apply migration 004.");
        return new(reader.GetInt64(0), reader.GetString(1), reader.GetInt32(2), reader.GetString(3),
            reader.GetString(4), reader.GetString(5), reader.GetBoolean(6), reader.GetBoolean(7), reader.GetBoolean(8));
    }

    public async Task<IResult> EditDelivery(SettingEdit edit)
    {
        var current = await Delivery();
        if (!Matches(current.Version)) return Stale();
        if (edit.Value == null || edit.Value.Length > 1024 || edit.Value.Any(char.IsControl))
            return Invalid("value", "Enter a single line of up to 1024 characters.");
        var value = edit.Value.Trim();
        if (value.Length == 0 && edit.Key != "senderName") return Invalid("value", "Enter a value.");
        string assignment;
        object stored = value;
        switch (edit.Key)
        {
            case "defaultPassword":
                if (!credentials.ValidPassword(edit.Value)) return PasswordError();
                assignment = "reset_secret=@value";
                stored = Protector(edit.Key).Protect(edit.Value);
                break;
            case "host":
                if (value.Length > 253 || Uri.CheckHostName(value) != UriHostNameType.Dns || !value.Contains('.'))
                    return Invalid("value", "Enter the SMTP server name.");
                assignment = "smtp_host=@value,smtp_secret='',smtp_user=''";
                break;
            case "port":
                if (!int.TryParse(value, out var port) || port is < 1 or > 65535)
                    return Invalid("value", "Enter a port from 1 to 65535.");
                assignment = "smtp_port=@value,smtp_secret='',smtp_user=''";
                stored = port;
                break;
            case "username":
                assignment = "smtp_user=@value,smtp_secret=''";
                stored = Protector(edit.Key).Protect(value);
                break;
            case "smtpPassword":
                if (!current.HasUsername) return Invalid("value", "Set the SMTP username first.");
                assignment = "smtp_secret=@value";
                stored = Protector(edit.Key).Protect(edit.Value);
                break;
            case "senderName":
                if (value.Length > 120) return Invalid("value", "Use up to 120 characters.");
                assignment = "sender_name=@value";
                break;
            case "senderEmail":
                if (value.Length > 254 || !MailAddress.TryCreate(value, out var address) || address.Address != value)
                    return Invalid("value", "Enter a valid email address.");
                assignment = "sender_email=@value";
                break;
            case "applicationUrl":
                if (!Uri.TryCreate(value, UriKind.Absolute, out var uri) || uri.Scheme != "https" ||
                    uri.UserInfo != "" || uri.Query != "" || uri.Fragment != "" || uri.AbsolutePath != "/")
                    return Invalid("value", "Enter the HTTPS base URL without a path, query or credentials.");
                assignment = "application_url=@value";
                stored = uri.GetLeftPart(UriPartial.Authority);
                break;
            default: return Invalid("key", "Unknown setting.");
        }
        // Only server-defined assignments reach SQL. Never write setting values to the audit log.
        await Execute("UPDATE security_email_settings SET " + assignment +
            ",version=version+1,updated_by=@actor,updated_at=now()", ("value", stored), ("actor", actor));
        await Audit((Guid)(await Scalar("SELECT id FROM security_email_settings"))!, "Updated " + edit.Key, null, null);
        return Results.Ok(await Delivery());
    }

    public async Task<IResult> TestEmail()
    {
        var recipient = (string)(await Scalar("SELECT email FROM users WHERE id=@actor", ("actor", actor)))!;
        var result = await Deliver(recipient, null);
        if (result != null) return result;
        await Audit(actor, "Test email submitted", null, null);
        return Results.NoContent();
    }

    async Task<IResult?> Deliver(string recipient, (Guid Id, string Name, long Version)? reset)
    {
        var settings = await Delivery();
        if (!settings.HasUsername || !settings.HasPassword || settings.SenderEmail == "")
            return Conflict("Complete SMTP credentials and sender email in Master setup first.");
        if (reset != null && (!settings.HasDefault || settings.ApplicationUrl == ""))
            return Conflict("Set the default password and application URL in Master setup first.");
        var brand = await GetSettings();
        try
        {
            string username, password, temporary = "";
            await using (var reader = await Sql(db, "SELECT smtp_user,smtp_secret,reset_secret FROM security_email_settings").ExecuteReaderAsync())
            {
                await reader.ReadAsync();
                username = Protector("username").Unprotect(reader.GetString(0));
                password = Protector("smtpPassword").Unprotect(reader.GetString(1));
                if (reset != null) temporary = Protector("defaultPassword").Unprotect(reader.GetString(2));
            }
            var subject = brand.ProductName + " – Test email";
            var body = "Your system administrator sent this message to test email delivery.";
            if (reset is { } target)
            {
                var changed = await Execute("""
                    UPDATE users SET password_hash=@hash,security_version=security_version+1,must_change_password=true,
                        version=version+1,updated_at=now() WHERE id=@id AND version=@version AND enabled
                    """, ("hash", credentials.Hash(temporary)), ("id", target.Id), ("version", target.Version));
                if (changed == 0) return Stale();
                await Audit(target.Id, "Password reset", null, null);
                subject = brand.ProductName + " – Password reset";
                body = PasswordResetEmail.Body(brand, target.Name, temporary, settings.ApplicationUrl + "/sign-in");
            }
            // AdminStore.Run rolls back the staged reset if the relay does not accept the message.
            await mail.Send(settings, username, password, recipient, subject, body);
            return null;
        }
        catch (CryptographicException) { return Conflict("Re-enter protected settings in Master setup."); }
        catch (Exception error) when (error is SmtpException or OperationCanceledException or FormatException or
            InvalidOperationException or IOException or System.Net.Sockets.SocketException or System.Security.Authentication.AuthenticationException)
        {
            return Conflict("Email submission could not be confirmed. Check SMTP settings. No password was changed.");
        }
    }
}
