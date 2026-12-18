public static class PasswordResetEmail
{
    public static string Body(Branding brand, string name, string password, string url) => $"""
        Dear {name.ReplaceLineEndings(" ")},

        Your system administrator has reset your password for {brand.ProductName}.

        Password: {password}

        Please sign in at {url} and change your password in My account to protect your account.
        If you did not expect this reset, contact your system administrator immediately.

        Regards,
        {(string.IsNullOrWhiteSpace(brand.CompanyName) ? brand.ProductName : brand.CompanyName)}
        """;
}
