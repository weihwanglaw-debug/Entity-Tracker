public static class PasswordResetEmail
{
    public static string Body(Branding brand, string name, string password, string url) => $"""
        Dear {name.ReplaceLineEndings(" ")},

        Your system administrator has reset your password for {brand.ProductName}.

        Temporary password: {password}

        Sign in at {url} and choose a new password before continuing.
        If you did not expect this reset, contact your system administrator immediately.

        Regards,
        {(string.IsNullOrWhiteSpace(brand.CompanyName) ? brand.ProductName : brand.CompanyName)}
        """;
}
