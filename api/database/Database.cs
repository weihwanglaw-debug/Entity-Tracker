using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using Npgsql;

public static class Database
{
    public static string Hash(string value) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)));

    public static NpgsqlCommand Sql(NpgsqlConnection connection, string sql, params (string, object)[] values)
    {
        var command = new NpgsqlCommand(sql, connection);
        foreach (var (name, value) in values) command.Parameters.AddWithValue(name, value);
        return command;
    }

    static string Read(string name)
    {
        using var stream = typeof(Database).Assembly.GetManifestResourceStream(name)!;
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd().Replace("\r\n", "\n");
    }

    public static async Task Migrate(NpgsqlDataSource db)
    {
        await using var connection = await db.OpenConnectionAsync();
        await using var transaction = await connection.BeginTransactionAsync();
        await Sql(connection, "SELECT pg_advisory_xact_lock(7470281)").ExecuteNonQueryAsync();
        var names = typeof(Database).Assembly.GetManifestResourceNames();
        var seedMaster = false;
        foreach (var name in names.Where(n => n.Contains(".migrations.")).Order())
        {
            var sql = Read(name);
            var id = name.Split('.')[^2];
            var existing = await Sql(connection, "SELECT to_regclass('public.schema_migrations') IS NOT NULL").ExecuteScalarAsync();
            if (existing is true)
            {
                var previous = await Sql(connection, "SELECT checksum FROM schema_migrations WHERE id=@id", ("id", id)).ExecuteScalarAsync();
                if (previous != null)
                {
                    if (!Equals(previous, Hash(sql))) throw new InvalidOperationException($"Changed migration: {id}");
                    continue;
                }
            }
            await Sql(connection, sql).ExecuteNonQueryAsync();
            if (id == "006_master_lists") seedMaster = true;
            await Sql(connection, "INSERT INTO schema_migrations(id,checksum) VALUES(@id,@hash)", ("id", id), ("hash", Hash(sql))).ExecuteNonQueryAsync();
        }
        if (!names.Any(n => n.Contains(".migrations."))) throw new InvalidOperationException("Missing migrations.");
        if (await Sql(connection,"SELECT NOT EXISTS (SELECT 1 FROM companies) AND NOT EXISTS (SELECT 1 FROM categories)").ExecuteScalarAsync() is true)
            await Sql(connection,Read("EntityHub.seed.lookups.sql")).ExecuteNonQueryAsync();
        if (seedMaster) await Sql(connection,Read("EntityHub.seed.master.sql")).ExecuteNonQueryAsync();
        await transaction.CommitAsync();
    }

    public static async Task Seed(NpgsqlDataSource db, string email, string password, ICredentials credentials)
    {
        if (!credentials.ValidPassword(password) || !System.Net.Mail.MailAddress.TryCreate(email, out var address) ||
            address.Address != email) throw new ArgumentException("Check the email and password length.");
        await using var connection = await db.OpenConnectionAsync();
        await using var transaction = await connection.BeginTransactionAsync();
        await Sql(connection, "SELECT pg_advisory_xact_lock(7470281)").ExecuteNonQueryAsync();
        var resource = typeof(Database).Assembly.GetManifestResourceNames().Single(n => n.EndsWith(".administrator.sql"));
        var count = await Sql(connection, Read(resource), ("email", email), ("hash", credentials.Hash(password))).ExecuteNonQueryAsync();
        await transaction.CommitAsync();
        Console.WriteLine(count > 0 ? "Administrator created." : "Existing accounts preserved.");
    }
}
