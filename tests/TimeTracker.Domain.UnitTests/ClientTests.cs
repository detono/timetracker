using FluentAssertions;
using TimeTracker.Domain.Entities;
using TimeTracker.Domain.Exceptions;
using Xunit;

namespace TimeTracker.Domain.UnitTests;

public class ClientTests {
    [Fact]
    public void Create_TrimsTheNameAndStartsActive() {
        var client = Client.Create("  Thovelko  ", " C-1042 ");

        client.Name.Should().Be("Thovelko");
        client.ExternalId.Should().Be("C-1042");
        client.IsActive.Should().BeTrue();
    }

    [Fact]
    public void Create_WithoutExternalId_LeavesItEmpty() {
        Client.Create("Viallant", "   ").ExternalId.Should().BeNull();
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public void Name_IsRequired(string name) {
        var create = () => Client.Create(name);
        create.Should().Throw<DomainException>();

        var client = Client.Create("Acme");
        var update = () => client.Update(name, null);
        update.Should().Throw<DomainException>();
    }

    [Fact]
    public void Name_CanBeAtMostTheMaxLength() {
        var create = () => Client.Create(new string('a', Client.MaxNameLength + 1));
        create.Should().Throw<DomainException>();

        Client.Create(new string('a', Client.MaxNameLength)).Name.Should().HaveLength(Client.MaxNameLength);
    }

    [Fact]
    public void Update_ChangesNameAndExternalId() {
        var client = Client.Create("Acme", "A-1");

        client.Update("Acme bv", null);

        client.Name.Should().Be("Acme bv");
        client.ExternalId.Should().BeNull();
        client.UpdatedAtUtc.Should().NotBeNull();
    }

    [Fact]
    public void DeactivateAndActivate_ToggleIsActive() {
        var client = Client.Create("Acme");

        client.Deactivate();
        client.IsActive.Should().BeFalse();

        client.Activate();
        client.IsActive.Should().BeTrue();
    }
}
