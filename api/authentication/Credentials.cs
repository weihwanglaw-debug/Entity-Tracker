using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;

public sealed record Security(int MinimumLength, int MaximumLength, int Attempts, int LockMinutes, int IdleMinutes, int SessionHours);
public interface ICredentials
{
    bool ValidPassword(string password);
    string Hash(string password);
    bool Verify(string hash, string password);
}

public sealed class Credentials(Security settings) : ICredentials
{
    readonly PasswordHasher<object> hasher = new(Options.Create(new PasswordHasherOptions { IterationCount = 210000 }));
    public bool ValidPassword(string password) => password.Length >= settings.MinimumLength && password.Length <= settings.MaximumLength;
    public string Hash(string password) => hasher.HashPassword(this, password);
    public bool Verify(string hash, string password) => hasher.VerifyHashedPassword(this, hash, password) != PasswordVerificationResult.Failed;
}
