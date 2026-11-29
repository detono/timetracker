using TimeTracker.Domain.Interfaces;

namespace TimeTracker.Infrastructure.Persistence.Repositories;

public class UnitOfWork(
    ApplicationDbContext context,
    IUserRepository users,
    ITimeEntryRepository timeEntries,
    IHourTypeRepository hourTypes,
    IProjectRepository projects,
    IClientRepository clients,
    IActivityRepository activities,
    ITenantRepository tenants,
    ITenantMailSettingsRepository mailSettings,
    IWorkScheduleRepository workSchedules,
    ILeaveRequestRepository leaveRequests,
    ILeaveBalanceRepository leaveBalances,
    IPublicHolidayRepository publicHolidays,
    IPasswordResetCodeRepository passwordResetCodes,
    ILockedMonthRepository lockedMonths,
    IAuditEntryRepository auditEntries,
    IRefreshTokenRepository refreshTokens,
    IWebhookRepository webhooks,
    IUserNotificationRepository notifications
) : IUnitOfWork {
    public IUserRepository Users { get; } = users;
    public ITimeEntryRepository TimeEntries { get; } = timeEntries;
    public IHourTypeRepository HourTypes { get; } = hourTypes;
    public IProjectRepository Projects { get; } = projects;
    public IClientRepository Clients { get; } = clients;
    public IActivityRepository Activities { get; } = activities;
    public ITenantRepository Tenants { get; } = tenants;
    public ITenantMailSettingsRepository MailSettings { get; } = mailSettings;
    public IWorkScheduleRepository WorkSchedules { get; } = workSchedules;
    public ILeaveRequestRepository LeaveRequests { get; } = leaveRequests;
    public ILeaveBalanceRepository LeaveBalances { get; } = leaveBalances;
    public IPublicHolidayRepository PublicHolidays { get; } = publicHolidays;
    public IPasswordResetCodeRepository PasswordResetCodes { get; } = passwordResetCodes;
    public ILockedMonthRepository LockedMonths { get; } = lockedMonths;
    public IAuditEntryRepository AuditEntries { get; } = auditEntries;
    public IRefreshTokenRepository RefreshTokens { get; } = refreshTokens;
    public IWebhookRepository Webhooks { get; } = webhooks;
    public IUserNotificationRepository Notifications { get; } = notifications;

    public Task<int> SaveChangesAsync(CancellationToken cancellationToken = default) =>
        context.SaveChangesAsync(cancellationToken);
}