namespace TimeTracker.Application.Activities.Dtos;

public record ActivityDto(Guid Id, string Name, bool IsActive) {
    public static ActivityDto From(Domain.Entities.Activity a) => new(a.Id, a.Name, a.IsActive);
}
