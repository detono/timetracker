using FluentAssertions;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Exceptions;
using Xunit;

namespace TimeTracker.Domain.UnitTests;

public class ActivityTests {
    [Fact]
    public void Create_TrimsTheNameAndStartsActive() {
        var activity = Activity.Create("  Tailored work ");

        activity.Name.Should().Be("Tailored work");
        activity.IsActive.Should().BeTrue();
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public void Name_IsRequired(string name) {
        var create = () => Activity.Create(name);
        create.Should().Throw<DomainException>();

        var activity = Activity.Create("Sales");
        var rename = () => activity.Rename(name);
        rename.Should().Throw<DomainException>();
    }

    [Fact]
    public void Name_CanBeAtMostTheMaxLength() {
        var create = () => Activity.Create(new string('a', Activity.MaxNameLength + 1));
        create.Should().Throw<DomainException>();
    }

    [Fact]
    public void Rename_ChangesTheName() {
        var activity = Activity.Create("Sales");

        activity.Rename("Pre-sales");

        activity.Name.Should().Be("Pre-sales");
        activity.UpdatedAtUtc.Should().NotBeNull();
    }

    [Fact]
    public void DeactivateAndActivate_ToggleIsActive() {
        var activity = Activity.Create("Support");

        activity.Deactivate();
        activity.IsActive.Should().BeFalse();

        activity.Activate();
        activity.IsActive.Should().BeTrue();
    }
}
