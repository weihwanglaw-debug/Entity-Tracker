using System.Net;
using System.Net.Mail;
using System.Text;

public sealed class SmtpSettings
{
    public string Host { get; set; } = "";
    public int Port { get; set; }
    public string Username { get; set; } = "";
    public string Password { get; set; } = "";
    public bool EnableSsl { get; set; }
}
public interface IEmailService
{
    Task Send(DeliverySettings settings, string recipient, string subject, string body);
}

public sealed class EmailService(SmtpSettings smtp) : IEmailService
{
    public async Task Send(DeliverySettings settings, string recipient, string subject, string body)
    {
        if (!smtp.EnableSsl || string.IsNullOrWhiteSpace(smtp.Host) || smtp.Port is < 1 or > 65535 ||
            string.IsNullOrWhiteSpace(smtp.Username) || string.IsNullOrEmpty(smtp.Password))
            throw new InvalidOperationException("SMTP requires a host, port, credentials and STARTTLS.");
        using var message = new MailMessage
        {
            From = new MailAddress(settings.SenderEmail, settings.SenderName),
            Subject = subject.ReplaceLineEndings(" "), Body = body,
            SubjectEncoding = Encoding.UTF8, BodyEncoding = Encoding.UTF8
        };
        message.To.Add(new MailAddress(recipient));
        using var client = new SmtpClient(smtp.Host, smtp.Port)
        {
            EnableSsl = true, Credentials = new NetworkCredential(smtp.Username, smtp.Password)
        };
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(12));
        await client.SendMailAsync(message, timeout.Token);
    }
}
