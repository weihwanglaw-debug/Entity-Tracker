using System.Net;
using System.Net.Mail;
using System.Text;

public interface IEmailService
{
    Task Send(DeliverySettings settings, string username, string password, string recipient, string subject, string body);
}

public sealed class EmailService : IEmailService
{
    public async Task Send(DeliverySettings settings, string username, string password, string recipient, string subject, string body)
    {
        using var message = new MailMessage
        {
            From = new MailAddress(settings.SenderEmail, settings.SenderName),
            Subject = subject.ReplaceLineEndings(" "), Body = body,
            SubjectEncoding = Encoding.UTF8, BodyEncoding = Encoding.UTF8
        };
        message.To.Add(new MailAddress(recipient));
        using var client = new SmtpClient(settings.Host, settings.Port)
        {
            EnableSsl = true, Credentials = new NetworkCredential(username, password)
        };
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(12));
        await client.SendMailAsync(message, timeout.Token);
    }
}
