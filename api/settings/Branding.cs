using Npgsql;
using System.Buffers.Binary;
using System.IO.Compression;
using static Database;

public record Branding(string ProductName, string CompanyName, bool HasLogo, long Version);
public record BrandingEdit(string ProductName, string CompanyName, string? Logo, bool RemoveLogo);
public record PersonalAccess(Grant[] Grants, Choice[] Firms, Choice[] Groups);

public static class SystemBrand
{
    public static async Task<Branding> Read(NpgsqlConnection db)
    {
        await using var reader = await Sql(db, "SELECT system_name,company_name,logo_data IS NOT NULL,version FROM system_settings").ExecuteReaderAsync();
        if (!await reader.ReadAsync()) throw new InvalidOperationException("Apply system settings migration.");
        return new(reader.GetString(0),reader.GetString(1),reader.GetBoolean(2),reader.GetInt64(3));
    }

    public static async Task<IResult> Logo(HttpContext context, NpgsqlDataSource source)
    {
        await using var db = await source.OpenConnectionAsync();
        context.Response.Headers.XContentTypeOptions = "nosniff";
        context.Response.Headers.ContentSecurityPolicy = "default-src 'none'; sandbox";
        return await Sql(db,"SELECT logo_data FROM system_settings").ExecuteScalarAsync() is byte[] bytes
            ? Results.File(bytes,"image/png") : Results.NotFound();
    }

    public static async Task<PersonalAccess> Personal(HttpContext context, NpgsqlDataSource source)
    {
        await using var db = await source.OpenConnectionAsync();
        var scope = await AccessEngine.Load(db, SessionAccess.UserId(context.User));
        // Resolve only IDs explicitly named in the current user's grants.
        async Task<Choice[]> Names(string sql, IEnumerable<Guid> ids) =>
            (await DirectoryData.Rows(db,sql,r => new Choice(r.GetGuid(0),r.GetString(1),r.GetBoolean(2)),
             ("ids",ids.Distinct().ToArray()))).ToArray();
        return new(scope.Grants,
            await Names("SELECT id,name,true FROM companies WHERE id=ANY(@ids)",scope.Grants.SelectMany(g => g.Block.Companies)),
            await Names("SELECT id,name,active FROM categories WHERE id=ANY(@ids)",scope.Grants.SelectMany(g => g.Block.Categories)));
    }

    // The browser decodes supported raster formats and submits an 8-bit RGB(A) PNG.
    public static bool ValidLogo(byte[] bytes)
    {
        if (bytes.Length is < 57 or > 1048576 || !bytes.AsSpan(0,8).SequenceEqual(new byte[]{137,80,78,71,13,10,26,10})) return false;
        int ReadInt(int i) => BinaryPrimitives.ReadInt32BigEndian(bytes.AsSpan(i,4));
        var width = ReadInt(16);
        var height = ReadInt(20);
        if (width is < 1 or > 512 || height is < 1 or > 512 || bytes[24]!=8 || bytes[25] is not (2 or 6) ||
            bytes[26]!=0 || bytes[27]!=0 || bytes[28]!=0) return false;
        using var compressed = new MemoryStream();
        int pos = 8;
        while (pos <= bytes.Length-12)
        {
            int count = ReadInt(pos);
            if (count < 0 || count > bytes.Length-pos-12) return false;
            var kind = bytes.AsSpan(pos+4,4);
            if (pos==8 && (!kind.SequenceEqual("IHDR"u8) || count!=13)) return false;
            uint crc=uint.MaxValue;
            foreach(var b in bytes.AsSpan(pos+4,count+4))
            {
                crc ^= b;
                for(var i=0;i<8;i++) crc=(crc>>1) ^ ((crc & 1)==1 ? 0xedb88320u : 0u);
            }
            if (~crc!=(uint)ReadInt(pos+8+count)) return false;
            if (kind.SequenceEqual("IDAT"u8)) compressed.Write(bytes,pos+8,count);
            else if (kind.SequenceEqual("IEND"u8))
            {
                if (pos+12!=bytes.Length || count!=0 || compressed.Length==0) return false;
                compressed.Position=0;
                try
                {
                    using var stream=new ZLibStream(compressed,CompressionMode.Decompress);
                    var row=new byte[1+width*(bytes[25]==6?4:3)];
                    for(int y=0;y<height;y++) { stream.ReadExactly(row); if(row[0]>4) return false; }
                    return stream.ReadByte()==-1;
                }
                catch(Exception ex) when(ex is IOException or InvalidDataException) { return false; }
            }
            else if (pos!=8 && !kind.SequenceEqual("sRGB"u8) && !kind.SequenceEqual("pHYs"u8) && !kind.SequenceEqual("gAMA"u8)) return false;
            pos+=12+count;
        }
        return false;
    }
}

public sealed partial class AdminStore
{
    public Task<Branding> GetSettings() => SystemBrand.Read(db);
    public async Task<IResult> SaveSettings(BrandingEdit edit)
    {
        var before = await GetSettings();
        if (!Matches(before.Version)) return Stale();
        if (string.IsNullOrWhiteSpace(edit.ProductName) || edit.ProductName.Trim().Length>80)
            return Invalid("productName","Enter a system name of up to 80 characters.");
        if (edit.CompanyName == null || edit.CompanyName.Trim().Length>120)
            return Invalid("companyName","Use at most 120 characters.");
        byte[] logo=[];
        if (edit.Logo != null)
        {
            try { if(edit.Logo.Length<=1398104) logo=Convert.FromBase64String(edit.Logo); }
            catch(FormatException) { return Invalid("logo","Choose a valid image."); }
            if(edit.RemoveLogo || !SystemBrand.ValidLogo(logo)) return Invalid("logo","Choose a valid PNG, JPEG or WebP image.");
        }
        await Execute("""
            UPDATE system_settings SET system_name=@product,company_name=@company,
                logo_data=CASE WHEN @remove THEN NULL WHEN @upload THEN @logo ELSE logo_data END,
                logo_content_type=CASE WHEN @remove THEN NULL WHEN @upload THEN 'image/png' ELSE logo_content_type END,
                updated_at=now(),updated_by=@actor,version=version+1
            """,("product",edit.ProductName.Trim()),("company",edit.CompanyName.Trim()),("remove",edit.RemoveLogo),
            ("upload",edit.Logo!=null),("logo",logo),("actor",actor));
        var after = await GetSettings();
        await Audit((Guid)(await Scalar("SELECT id FROM system_settings"))!,"System settings updated",before,after);
        return Results.Ok(after);
    }
}
