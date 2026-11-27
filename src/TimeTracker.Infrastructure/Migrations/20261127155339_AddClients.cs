using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace TimeTracker.Infrastructure.Migrations
{
    /// <summary>
    /// Turns the free-text client name on projects into a Clients table. Every company gets
    /// one client per distinct name; names that only differ in case or surrounding spaces
    /// ("Acme", " acme ") become one client, spelled the way its oldest project had it.
    /// </summary>
    public partial class AddClients : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Clients",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    ExternalId = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    IsActive = table.Column<bool>(type: "boolean", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    UpdatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Clients", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Clients_Tenants_TenantId",
                        column: x => x.TenantId,
                        principalTable: "Tenants",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Clients_TenantId",
                table: "Clients",
                column: "TenantId");

            migrationBuilder.AddColumn<Guid>(
                name: "ClientId",
                table: "Projects",
                type: "uuid",
                nullable: true);

            // Names were checked to 100 characters but stored as text, hence the left().
            migrationBuilder.Sql("""
                INSERT INTO "Clients" ("Id", "Name", "ExternalId", "IsActive", "CreatedAtUtc", "UpdatedAtUtc", "TenantId")
                SELECT gen_random_uuid(), "Name", NULL, TRUE, now(), NULL, "TenantId"
                FROM (
                    SELECT DISTINCT ON ("TenantId", lower(left(btrim("ClientName"), 100)))
                        "TenantId", left(btrim("ClientName"), 100) AS "Name"
                    FROM "Projects"
                    WHERE btrim(coalesce("ClientName", '')) <> ''
                    ORDER BY "TenantId", lower(left(btrim("ClientName"), 100)), "CreatedAtUtc"
                ) AS names;
                """);

            migrationBuilder.Sql("""
                UPDATE "Projects" AS p
                SET "ClientId" = c."Id"
                FROM "Clients" AS c
                WHERE c."TenantId" = p."TenantId"
                  AND lower(c."Name") = lower(left(btrim(p."ClientName"), 100));
                """);

            migrationBuilder.DropColumn(
                name: "ClientName",
                table: "Projects");

            // One name per company, ignoring case. EF can't model an index on lower(), so it lives here.
            migrationBuilder.Sql("""
                CREATE UNIQUE INDEX "IX_Clients_TenantId_LowerName" ON "Clients" ("TenantId", lower("Name"));
                """);

            migrationBuilder.CreateIndex(
                name: "IX_Projects_ClientId",
                table: "Projects",
                column: "ClientId");

            migrationBuilder.AddForeignKey(
                name: "FK_Projects_Clients_ClientId",
                table: "Projects",
                column: "ClientId",
                principalTable: "Clients",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <summary>Puts the client's name back on each project. Client codes and archiving are lost.</summary>
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ClientName",
                table: "Projects",
                type: "text",
                nullable: true);

            migrationBuilder.Sql("""
                UPDATE "Projects" AS p
                SET "ClientName" = c."Name"
                FROM "Clients" AS c
                WHERE c."Id" = p."ClientId";
                """);

            migrationBuilder.DropForeignKey(
                name: "FK_Projects_Clients_ClientId",
                table: "Projects");

            migrationBuilder.DropIndex(
                name: "IX_Projects_ClientId",
                table: "Projects");

            migrationBuilder.DropColumn(
                name: "ClientId",
                table: "Projects");

            migrationBuilder.DropTable(
                name: "Clients");
        }
    }
}
