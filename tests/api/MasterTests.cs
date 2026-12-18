using System.Net;
using Xunit;

public partial class AdminTests
{
    static async Task CheckMasterLists(HttpClient admin, string stamp)
    {
        const string cats = "master/categories";
        const string docs = "master/document-types";
        const string obs = "master/obligation-types";
        const string reminders = "master/reminder-types";
        const string providers = "master/service-providers";
        async Task<Guid> Add(string route, MasterEdit input) => await SavedId(await Send(admin,"POST",route,input));
        async Task Remove(string route, Guid id, long version = 1) =>
            Assert.Equal(id,await SavedId(await Send(admin,"DELETE",route + "/" + id,null,version)));
        async Task Invalid(string route, MasterEdit input) =>
            Assert.Equal(HttpStatusCode.BadRequest,(await Send(admin,"POST",route,input)).StatusCode);
        var entry = new MasterEdit("Review " + stamp,true);
        var cat = await Add(cats,entry);
        var catPath = cats + "/" + cat;
        Assert.Equal(HttpStatusCode.Conflict,(await Send(admin,"POST",cats,entry with { Name = entry.Name.ToUpperInvariant() })).StatusCode);
        var block = new AccessBlock(null,true,[],false,[cat],false);
        var role = await SavedId(await Send(admin,"POST","roles",new RoleEdit("Review " + stamp,"",[block])));
        Assert.Equal(HttpStatusCode.Conflict,(await Send(admin,"DELETE",catPath,null,1)).StatusCode);
        await Remove("roles",role);
        var doc = entry with { Categories = [cat], MaximumAgeDays = 90 };
        await Invalid(docs,doc with { NeedsExpiry = true });
        await Invalid(docs,doc with { MaximumAgeDays = 0 });
        var second = await Add(cats,entry with { Name = "Second " + stamp });
        var d = await Add(docs,doc with { Categories = [cat,second] });
        var other = await Add(docs,entry with { Name = "Another " + stamp, Categories = [cat] });
        var filtered = await Get<PageResult<MasterRow>>(admin,docs + "?category=" + second + "&active=true&Search=" + stamp);
        Assert.Equal(d, Assert.Single(filtered.Items).Id);
        var paged = await Get<PageResult<MasterRow>>(admin,docs + "?category=" + cat + "&PageSize=1");
        Assert.Equal(2,paged.Total);
        Assert.Equal(other, Assert.Single(paged.Items).Id);
        Assert.Empty((await Get<PageResult<MasterRow>>(admin,docs + "?category=" + second + "&active=false")).Items);
        await Remove(docs,other);
        Assert.Equal(HttpStatusCode.Conflict,(await Send(admin,"DELETE",catPath,null,1)).StatusCode);
        var ob = await Add(obs,entry with { Categories = [cat] });
        await SavedId(await Send(admin,"PUT",catPath,entry with { Active = false },1));
        Assert.Equal(HttpStatusCode.PreconditionFailed,(await Send(admin,"PUT",catPath,entry,1)).StatusCode);
        await Invalid(obs,entry with { Name = stamp, Categories = [cat] });
        await Invalid(docs,doc with { Name = stamp });
        await SavedId(await Send(admin,"PUT",docs + "/" + d,doc with { NeedsExpiry = true,MaximumAgeDays = null },1));
        await Remove(docs,d,2);
        await Remove(cats,second);
        Assert.Equal(HttpStatusCode.Conflict,(await Send(admin,"DELETE",catPath,null,2)).StatusCode);
        await Remove(obs,ob);
        await Remove(cats,cat,2);
        var timing = entry with { Steps = [new(30,7),new(5,1)], OverdueDays = 2, EscalationDays = 3 };
        await Invalid(reminders,timing with { Steps = [] });
        await Invalid(reminders,timing with { Steps = [new(-1,1)] });
        await Invalid(reminders,timing with { Steps = [new(3,0)] });
        await Invalid(reminders,timing with { Steps = [new(3,1),new(3,2)] });
        await Invalid(reminders,timing with { Steps = [new(3,1),new(10,2)] });
        await Invalid(reminders,timing with { EscalationDays = -1 });
        await Invalid(reminders,timing with { OverdueDays = 0 });
        var reminder = await Add(reminders,timing);
        var detail = await Get<MasterRow>(admin,reminders + "/" + reminder);
        Assert.Equal(timing.Steps,detail.Entry.Steps);
        await SavedId(await Send(admin,"PUT",reminders + "/" + reminder,timing with { Steps = [new(8,2)],EscalationDays = null },1));
        Assert.Single((await Get<MasterRow>(admin,reminders + "/" + reminder)).Entry.Steps!);
        await Remove(reminders,reminder,2);
        var provider = entry with { Kind = "Registered agent", Jurisdiction = "BVI", Email = "service@example.test",
            Appointed = new DateOnly(2025,1,1), ContractExpiry = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(10)) };
        await Invalid(providers,provider with { Email = "invalid" });
        await Invalid(providers,provider with { ContractExpiry = new DateOnly(2024,1,1) });
        var firm = await Add(providers,provider);
        var filter = await Get<PageResult<MasterRow>>(admin,providers + "?active=true&Search=" + stamp);
        Assert.InRange(Assert.Single(filter.Items).DaysToExpiry!.Value,9,11);
        await Remove(providers,firm);
    }
}
