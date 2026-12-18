public static class AdminEndpoints
{
    public static void MapAdmin(this RouteGroupBuilder parent)
    {
        var group = parent.MapGroup("").RequireAuthorization("Admin").WithTags("Administration");
        group.ProducesProblem(401).ProducesProblem(403).ProducesProblem(404)
            .ProducesValidationProblem().ProducesProblem(409).ProducesProblem(412);
        group.AddEndpointFilter((context,next) => context.HttpContext.RequestServices.GetRequiredService<AdminStore>().Run(context,next));
        group.MapGet("/system-settings",(AdminStore store) => store.GetSettings()).WithName("GetSettings");
        group.MapPut("/system-settings",(AdminStore store,BrandingEdit edit) => store.SaveSettings(edit))
            .WithMetadata(new Microsoft.AspNetCore.Mvc.RequestSizeLimitAttribute(1500000)).WithName("SaveSettings").Produces<Branding>();
        group.MapGet("/system-settings/email", (AdminStore store) => store.Delivery()).WithName("GetDelivery");
        group.MapPut("/system-settings/email", (AdminStore store, SettingEdit input) => store.EditDelivery(input))
            .WithName("SaveDelivery").Produces<DeliverySettings>();
        group.MapPost("/system-settings/test-email", (AdminStore store) => store.TestEmail()).WithName("TestEmail").Produces(204);
        group.MapGet("/master/{list}", (AdminStore store, string list, [AsParameters] ListQuery q, bool? active, Guid? category) =>
            store.ListMaster(list,q,active,category)).WithName("ListMaster").Produces<PageResult<MasterRow>>();
        group.MapGet("/master/reminder-types/{id:guid}", (AdminStore store, Guid id) =>
            store.Reminder(id)).WithName("GetReminder").Produces<MasterRow>();
        group.MapPost("/master/{list}", (AdminStore store, string list, MasterEdit input) =>
            store.SaveMaster(list,null,input)).WithName("CreateMaster").Produces<Saved>();
        group.MapPut("/master/{list}/{id:guid}", (AdminStore store, string list, Guid id, MasterEdit input) =>
            store.SaveMaster(list,id,input)).WithName("UpdateMaster").Produces<Saved>();
        group.MapDelete("/master/{list}/{id:guid}", (AdminStore store, string list, Guid id) =>
            store.DeleteMaster(list,id)).WithName("DeleteMaster").Produces<Saved>();
        group.MapGet("/users",(AdminStore store,[AsParameters] ListQuery q, Guid? role,string? status) => store.ListUsers(q,role,status))
            .WithName("ListUsers").Produces<PageResult<UserView>>();
        group.MapGet("/users/{id:guid}",(AdminStore store,Guid id) => store.User(id)).WithName("GetUser").Produces<UserView>();
        group.MapGet("/users/{id:guid}/effective-access",(AdminStore store,Guid id) => store.Effective(id)).WithName("GetAccess").Produces<AccessScope>();
        group.MapPost("/users",(AdminStore store, UserEdit input) => store.SaveUser(null,input)).WithName("CreateUser").Produces<Saved>();
        group.MapPut("/users/{id:guid}",(AdminStore store,Guid id,UserEdit input) => store.SaveUser(id,input)).WithName("UpdateUser").Produces<Saved>();
        group.MapPost("/users/{id:guid}/reset-password",(AdminStore store,Guid id) => store.Reset(id)).WithName("ResetPassword").Produces<Saved>();
        group.MapGet("/roles",(AdminStore store,[AsParameters] ListQuery q) => store.ListRoles(q)).WithName("ListRoles").Produces<PageResult<RoleView>>();
        group.MapGet("/roles/{id:guid}",(AdminStore store,Guid id) => store.Role(id)).WithName("GetRole").Produces<RoleView>();
        group.MapPost("/roles",(AdminStore store,RoleEdit input) => store.SaveRole(null,input)).WithName("CreateRole").Produces<Saved>();
        group.MapPut("/roles/{id:guid}",(AdminStore store,Guid id,RoleEdit input) => store.SaveRole(id,input)).WithName("UpdateRole").Produces<Saved>();
        group.MapDelete("/roles/{id:guid}",(AdminStore store,Guid id) => store.DeleteRole(id)).WithName("DeleteRole").Produces<Saved>();
        group.MapPost("/roles/{id:guid}/duplicate",(AdminStore store,Guid id,CopyRole input) => store.Duplicate(id,input)).WithName("DuplicateRole").Produces<Saved>();
        group.MapGet("/roles/{id:guid}/members",(AdminStore store,Guid id,[AsParameters] ListQuery q) => store.Members(id,q)).WithName("GetMembers").Produces<PageResult<UserView>>();
        group.MapPut("/roles/{id:guid}/members",(AdminStore store,Guid id,MembersEdit input) => store.SaveMembers(id,input)).WithName("UpdateMembers").Produces<Saved>();
        group.MapGet("/roles/{id:guid}/history",(AdminStore store,Guid id,[AsParameters] ListQuery q) => store.History(id,q)).WithName("GetHistory").Produces<PageResult<HistoryEntry>>();
        group.MapGet("/companies",(AdminStore store,[AsParameters] ListQuery q) => store.Lookup(q,false)).WithName("ListCompanies").Produces<PageResult<Choice>>();
        group.MapGet("/categories",(AdminStore store,[AsParameters] ListQuery q,bool? active) => store.Lookup(q,true,active)).WithName("ListCategories").Produces<PageResult<Choice>>();
    }
}
