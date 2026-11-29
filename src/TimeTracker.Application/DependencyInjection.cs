using System.Reflection;
using FluentValidation;
using MediatR;
using Microsoft.Extensions.DependencyInjection;
using TimeTracker.Application.Common.Behaviours;
using TimeTracker.Application.Leave;

namespace TimeTracker.Application;

/// <summary>
/// Composition-root extension for wiring up the Application layer. Keeping this here
/// (rather than in the API project) means the API only needs to know "Add the Application
/// layer", respecting the Dependency Inversion Principle.
/// </summary>
public static class DependencyInjection {
    public static IServiceCollection AddApplication(this IServiceCollection services) {
        var assembly = Assembly.GetExecutingAssembly();

        services.AddMediatR(cfg => cfg.RegisterServicesFromAssembly(assembly));
        services.AddValidatorsFromAssembly(assembly);
        services.AddTransient(typeof(IPipelineBehavior<,>), typeof(ValidationBehaviour<,>));
        services.AddScoped<LeaveService>();
        services.AddScoped<LockedMonths.MonthLocks>();
        services.AddScoped<AuditLog.AuditTrail>();
        services.AddScoped<LeaveNotifications>();
        services.AddScoped<Webhooks.WebhookQueue>();
        services.AddScoped<Notifications.NotificationFeed>();
        services.AddScoped<Webhooks.WebhookDeliveryProcessor>();
        services.AddScoped<LeaveRequests.LeaveRequestMapper>();
        services.AddScoped<HoursOverview.HoursOverviewLoader>();
        // CHANGELOG.md, read once, for the "What's new" notes.
        services.AddSingleton(_ => WhatsNew.ReleaseNotes.LoadEmbedded());

        return services;
    }
}