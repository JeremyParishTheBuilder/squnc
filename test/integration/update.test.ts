import { describe, it, expect } from "vitest";
import { createTestPostgresSql } from "../utils/engineHelpers.ts";
import { case_, col, table } from "../../src/ast/dsl.ts";
import {
  SQL_DECIMAL,
  SQL_INTEGER,
  SQL_VARCHAR,
} from "../../src/types/SqlType.ts";
import { createTableTestSpec } from "../utils/buildSchema.ts";

describe("Integration::update", () => {
  it("updates a single row", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();

    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([[1, "Alice"]])
      .execute();

    sql
      .update("Users")
      .set({
        Name: "Bob",
      })
      .where(col("Id").eq(1))
      .execute();

    const results = sql.select("*").from("Users").execute();

    expect(results!.rows).toEqual([
      {
        index: 0,
        values: [1, "Bob"],
      },
    ]);
  });

  it("updates all rows matching a predicate", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([
        [1, "Alice"],
        [2, "Bob"],
        [3, "Charlie"],
      ])
      .execute();

    sql
      .update("Users")
      .set({
        Name: "Updated",
      })
      .where(col("Id").gt(1))
      .execute();

    const results = sql.select("*").from("Users").execute();

    expect(results!.rows).toEqual([
      {
        index: 0,
        values: [1, "Alice"],
      },
      {
        index: 1,
        values: [2, "Updated"],
      },
      {
        index: 2,
        values: [3, "Updated"],
      },
    ]);
  });

  it("rejects updates that create duplicate primary keys", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([
        [1, "Alice"],
        [2, "Bob"],
      ])
      .execute();

    expect(() => {
      sql
        .update("Users")
        .set({
          Id: 2,
        })
        .where(col("Id").eq(1))
        .execute();
    }).toThrow();
  });

  it("rejects updates that violate unique constraints", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
          Email: {
            type: SQL_VARCHAR,
            nullable: false,
            unique: true,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Email"])
      .values([
        [1, "alice@test.com"],
        [2, "bob@test.com"],
      ])
      .execute();

    expect(() => {
      sql
        .update("Users")
        .set({
          Email: "bob@test.com",
        })
        .where(col("Id").eq(1))
        .execute();
    }).toThrow();
  });

  it("rejects updates with missing foreign key parents", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Posts", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
          UserId: {
            type: SQL_DECIMAL,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .alterTable("Posts")
      .addConstraint("Posts_FK")
      .foreignKey(["UserId"])
      .references("Users", ["Id"])
      .execute();

    sql
      .insertInto("Users", ["Id"])
      .values([[1]])
      .execute();

    sql
      .insertInto("Posts", ["Id", "UserId"])
      .values([[1, 1]])
      .execute();

    expect(() => {
      sql
        .update("Posts")
        .set({
          UserId: 999,
        })
        .where(col("Id").eq(1))
        .execute();
    }).toThrow();
  });

  it("cascades foreign key updates", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Posts", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
          UserId: {
            type: SQL_DECIMAL,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .alterTable("Posts")
      .addConstraint("Posts_FK")
      .foreignKey(["UserId"])
      .references("Users", ["Id"])
      .onUpdate("cascade")
      .execute();

    sql
      .insertInto("Users", ["Id"])
      .values([[1]])
      .execute();

    sql
      .insertInto("Posts", ["Id", "UserId"])
      .values([[1, 1]])
      .execute();

    sql
      .update("Users")
      .set({
        Id: 2,
      })
      .where(col("Id").eq(1))
      .execute();

    const results = sql.select("*").from("Posts").execute();

    expect(results!.rows).toEqual([
      {
        index: 0,
        values: [1, 2],
      },
    ]);
  });

  it("updates PKs atomically using CASE expression", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: { type: SQL_DECIMAL, nullable: false, primaryKey: true },
          Name: { type: SQL_VARCHAR },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([
        [1, "A"],
        [2, "B"],
      ])
      .execute();

    sql
      .update("Users")
      .set({
        Id: case_()
          .when(col("Id").eq(1))
          .then(2)
          .when(col("Id").eq(2))
          .then(1)
          .else(col("Id")),
      })
      .execute();

    const results = sql.select("*").from("Users").execute();

    expect(results!.rows).toEqual([
      { index: 0, values: [2, "A"] },
      { index: 1, values: [1, "B"] },
    ]);
  });

  it("updates using arithmetic expressions", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: { type: SQL_DECIMAL, nullable: false, primaryKey: true },
          Name: { type: SQL_VARCHAR },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([
        [1, "A"],
        [2, "B"],
      ])
      .execute();

    sql
      .update("Users")
      .set({
        Id: col("Id").add(1),
      })
      .execute();

    const results = sql.select("*").from("Users").execute();

    expect(results!.rows).toEqual([
      { index: 0, values: [2, "A"] },
      { index: 1, values: [3, "B"] },
    ]);
  });

  it("rejects inserts violating checks", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();

    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Age: {
            type: SQL_DECIMAL,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .alterTable("Users")
      .addConstraint("CHK_Adult")
      .check(col("Age").gte(18))
      .execute();

    sql
      .insertInto("Users", ["Age"])
      .values([[20]])
      .execute();

    expect(() => {
      sql
        .update("Users")
        .set({
          Age: 10,
        })
        .execute();
    }).toThrow();
  });

  it("allows updates satisfying checks", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();

    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Age: {
            type: SQL_DECIMAL,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .alterTable("Users")
      .addConstraint("CHK_Adult")
      .check(col("Age").gte(18))
      .execute();

    sql
      .insertInto("Users", ["Age"])
      .values([[20]])
      .execute();

    expect(() => {
      sql
        .update("Users")
        .set({
          Age: 22,
        })
        .execute();
    }).not.toThrow();
  });

  it("rejects entire update when one row violates a check", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();

    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Age: {
            type: SQL_DECIMAL,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .alterTable("Users")
      .addConstraint("CHK_Adult")
      .check(col("Age").gte(18))
      .execute();

    sql
      .insertInto("Users", ["Age"])
      .values([[20], [30]])
      .execute();

    expect(() => {
      sql
        .update("Users")
        .set({
          Age: col("Age").subtract(10),
        })
        .execute();
    }).toThrow();

    const users = sql.select("*").from("Users").execute();

    expect(users!.rows).toEqual([
      {
        index: 0,
        values: [20],
      },
      {
        index: 1,
        values: [30],
      },
    ]);
  });

  it("uses an explicit DEFAULT value", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
            defaultValue: "Anonymous",
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([[1, "Alice"]])
      .execute();

    sql
      .update("Users")
      .set({
        Name: sql.DEFAULT,
      })
      .where(col("Id").eq(1))
      .execute();

    const results = sql.select("*").from("Users").execute();

    expect(results!.rows).toEqual([
      {
        index: 0,
        values: [1, "Anonymous"],
      },
    ]);
  });

  it("uses NULL for DEFAULT on a nullable column without a default", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: true,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([[1, "Alice"]])
      .execute();

    sql
      .update("Users")
      .set({
        Name: sql.DEFAULT,
      })
      .where(col("Id").eq(1))
      .execute();

    const results = sql.select("*").from("Users").execute();

    expect(results!.rows).toEqual([
      {
        index: 0,
        values: [1, null],
      },
    ]);
  });

  it("rejects DEFAULT on a non-nullable column without a default", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([[1, "Alice"]])
      .execute();

    expect(() => {
      sql
        .update("Users")
        .set({
          Name: sql.DEFAULT,
        })
        .where(col("Id").eq(1))
        .execute();
    }).toThrow(/Cannot resolve default.*Name/);
  });

  it("uses CURRENT_TIMESTAMP in an update expression", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
          UpdatedAt: {
            type: SQL_VARCHAR,
            nullable: true,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "UpdatedAt"])
      .values([[1, null]])
      .execute();

    const before = Date.now();

    sql
      .update("Users")
      .set({
        UpdatedAt: sql.CURRENT_TIMESTAMP,
      })
      .where(col("Id").eq(1))
      .execute();

    const after = Date.now();

    const results = sql.select("*").from("Users").execute();

    const value = results!.rows[0].values[1];

    expect(typeof value).toBe("string");

    const timestamp = Date.parse(value as string);

    expect(timestamp).toBeGreaterThanOrEqual(before);
    expect(timestamp).toBeLessThanOrEqual(after);
  });

  it("uses NOW in an update expression", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
          UpdatedAt: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "UpdatedAt"])
      .values([[1, "initial"]])
      .execute();

    sql
      .update("Users")
      .set({
        UpdatedAt: sql.NOW(),
      })
      .where(col("Id").eq(1))
      .execute();

    const results = sql.select("*").from("Users").execute();

    const value = results!.rows[0].values[1];

    expect(typeof value).toBe("string");
    expect(Number.isNaN(Date.parse(value as string))).toBe(false);
  });

  it("rejects duplicate column assignments", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([[1, "Alice"]])
      .execute();

    expect(() => {
      sql
        .update("Users")
        .set({
          Name: "Bob",
          name: "Charlie",
        })
        .execute();
    }).toThrow();
  });

  it("updates using values from a FROM table", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Profiles", {
          UserId: {
            type: SQL_DECIMAL,
            nullable: false,
          },
          DisplayName: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([
        [1, "Alice"],
        [2, "Bob"],
      ])
      .execute();

    sql
      .insertInto("Profiles", ["UserId", "DisplayName"])
      .values([
        [1, "Alice Updated"],
        [2, "Bob Updated"],
      ])
      .execute();

    sql
      .update("Users")
      .set({
        Name: col("Profiles.DisplayName"),
      })
      .from("Profiles")
      .where(col("Users.Id").eq(col("Profiles.UserId")))
      .execute();

    const results = sql.select("*").from("Users").execute();

    expect(results!.rows).toEqual([
      { index: 0, values: [1, "Alice Updated"] },
      { index: 1, values: [2, "Bob Updated"] },
    ]);
  });

  it("updates only target rows matching the FROM predicate", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Profiles", {
          UserId: {
            type: SQL_DECIMAL,
            nullable: false,
          },
          DisplayName: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([
        [1, "Alice"],
        [2, "Bob"],
        [3, "Charlie"],
      ])
      .execute();

    sql
      .insertInto("Profiles", ["UserId", "DisplayName"])
      .values([
        [1, "Alice Updated"],
        [3, "Charlie Updated"],
      ])
      .execute();

    sql
      .update("Users")
      .set({
        Name: col("Profiles.DisplayName"),
      })
      .from("Profiles")
      .where(col("Users.Id").eq(col("Profiles.UserId")))
      .execute();

    const results = sql.select("*").from("Users").execute();

    expect(results!.rows).toEqual([
      { index: 0, values: [1, "Alice Updated"] },
      { index: 1, values: [2, "Bob"] },
      { index: 2, values: [3, "Charlie Updated"] },
    ]);
  });

  it("updates using aliases for target and FROM tables", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Profiles", {
          UserId: {
            type: SQL_DECIMAL,
            nullable: false,
          },
          DisplayName: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([[1, "Alice"]])
      .execute();

    sql
      .insertInto("Profiles", ["UserId", "DisplayName"])
      .values([[1, "Alice Updated"]])
      .execute();

    sql
      .update(table("Users").as("u"))
      .set({
        Name: col("p.DisplayName"),
      })
      .from(table("Profiles").as("p"))
      .where(col("u.Id").eq(col("p.UserId")))
      .execute();

    const results = sql.select("*").from("Users").execute();

    expect(results!.rows).toEqual([{ index: 0, values: [1, "Alice Updated"] }]);
  });

  it("does not update rows when no FROM rows match", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Profiles", {
          UserId: {
            type: SQL_DECIMAL,
            nullable: false,
          },
          DisplayName: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([[1, "Alice"]])
      .execute();

    sql
      .insertInto("Profiles", ["UserId", "DisplayName"])
      .values([[2, "Bob Updated"]])
      .execute();

    sql
      .update("Users")
      .set({
        Name: col("Profiles.DisplayName"),
      })
      .from("Profiles")
      .where(col("Users.Id").eq(col("Profiles.UserId")))
      .execute();

    const results = sql.select("*").from("Users").execute();

    expect(results!.rows).toEqual([{ index: 0, values: [1, "Alice"] }]);
  });

  it("rejects updates when multiple FROM rows match the same target row, the target table remains unchanged", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Profiles", {
          UserId: {
            type: SQL_DECIMAL,
            nullable: false,
          },
          DisplayName: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([[1, "Alice"]])
      .execute();

    sql
      .insertInto("Profiles", ["UserId", "DisplayName"])
      .values([
        [1, "Alice One"],
        [1, "Alice Two"],
      ])
      .execute();

    expect(() => {
      sql
        .update("Users")
        .set({
          Name: col("Profiles.DisplayName"),
        })
        .from("Profiles")
        .where(col("Users.Id").eq(col("Profiles.UserId")))
        .execute();
    }).toThrow();

    const results = sql.select("*").from("Users").execute();

    expect(results!.rows.map((row) => row.values)).toEqual([[1, "Alice"]]);
  });

  it("UPDATE consumes a joined relation rather than only a single table", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_INTEGER,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Profiles", {
          UserId: {
            type: SQL_INTEGER,
            nullable: false,
          },
          SettingId: {
            type: SQL_INTEGER,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Settings", {
          Id: {
            type: SQL_INTEGER,
            nullable: false,
          },
          DisplayName: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([
        [1, "Alice"],
        [2, "Bob"],
      ])
      .execute();

    sql
      .insertInto("Profiles", ["UserId", "SettingId"])
      .values([
        [1, 2],
        [2, 1],
      ])
      .execute();

    sql
      .insertInto("Settings", ["Id", "DisplayName"])
      .values([
        [1, "Bob One"],
        [2, "Alice Two"],
      ])
      .execute();

    sql
      .update(table("Users").as("u"))
      .set({
        Name: col("s.DisplayName"),
      })
      .from(table("Profiles").as("p"))
      .innerJoin(table("Settings").as("s"))
      .on(col("p.SettingId").eq(col("s.Id")))
      .where(col("u.Id").eq(col("p.UserId")))
      .execute();

    const results = sql.select("*").from("Users").fetch();

    expect(results.rows.map((r) => r.values)).toEqual([
      [1, "Alice Two"],
      [2, "Bob One"],
    ]);
  });

  it("supports aliases for the UPDATE target and FROM source", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Profiles", {
          UserId: {
            type: SQL_DECIMAL,
            nullable: false,
          },
          DisplayName: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([
        [1, "Alice"],
        [2, "Bob"],
      ])
      .execute();

    sql
      .insertInto("Profiles", ["UserId", "DisplayName"])
      .values([
        [1, "Alice One"],
        [2, "Bob Two"],
      ])
      .execute();

    sql
      .update("Users")
      .as("u")
      .set({
        Name: col("p.DisplayName"),
      })
      .from("Profiles")
      .as("p")
      .where(col("u.Id").eq(col("p.UserId")))
      .execute();

    const results = sql.select("*").from("Users").fetch();

    expect(results.rows.map((r) => r.values)).toEqual([
      [1, "Alice One"],
      [2, "Bob Two"],
    ]);
  });

  it("resolves three-part database-qualified column references in UPDATE ... FROM", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_INTEGER,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Profiles", {
          UserId: {
            type: SQL_INTEGER,
            nullable: false,
          },
          DisplayName: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([
        [1, "Alice"],
        [2, "Bob"],
      ])
      .execute();

    sql
      .insertInto("Profiles", ["UserId", "DisplayName"])
      .values([
        [1, "Alice Updated"],
        [2, "Bob Updated"],
      ])
      .execute();

    sql
      .update(table("Users").as("u"))
      .set({
        Name: col("DB1.Profiles.DisplayName"),
      })
      .from(table("DB1.Profiles"))
      .where(col("u.Id").eq(col("DB1.Profiles.UserId")))
      .execute();

    const results = sql.select("*").from("Users").fetch();

    expect(results.rows.map((r) => r.values)).toEqual([
      [1, "Alice Updated"],
      [2, "Bob Updated"],
    ]);
  });

  it("handles unaliased property references alongside aliased column references in UPDATE ... FROM", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_INTEGER,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Profiles", {
          UserId: {
            type: SQL_INTEGER,
            nullable: false,
          },
          DisplayName: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([
        [1, "Alice"],
        [2, "Bob"],
      ])
      .execute();

    sql
      .insertInto("Profiles", ["UserId", "DisplayName"])
      .values([
        [1, "Alice From Property"],
        [2, "Bob From Property"],
      ])
      .execute();

    sql
      .update(table("Users").as("u"))
      .set({
        Name: col("DisplayName"),
      })
      .from(table("Profiles").as("p"))
      .where(col("u.Id").eq(col("p.UserId")))
      .execute();

    const results = sql.select("*").from("Users").fetch();

    expect(results.rows.map((r) => r.values)).toEqual([
      [1, "Alice From Property"],
      [2, "Bob From Property"],
    ]);
  });

  it("resolves three-part column references in both SET and WHERE using relation aliases", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_INTEGER,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Profiles", {
          UserId: {
            type: SQL_INTEGER,
            nullable: false,
          },
          DisplayName: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([
        [1, "Alice"],
        [2, "Bob"],
      ])
      .execute();

    sql
      .insertInto("Profiles", ["UserId", "DisplayName"])
      .values([
        [1, "Alice Alias"],
        [2, "Bob Alias"],
      ])
      .execute();

    sql
      .update(table("Users").as("u"))
      .set({
        Name: col("DB1.p.DisplayName"),
      })
      .from(table("DB1.Profiles").as("p"))
      .where(col("DB1.u.Id").eq(col("DB1.p.UserId")))
      .execute();

    const results = sql.select("*").from("Users").fetch();

    expect(results.rows.map((r) => r.values)).toEqual([
      [1, "Alice Alias"],
      [2, "Bob Alias"],
    ]);
  });

  it("rejects referencing an aliased relation by its original table name", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_INTEGER,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Profiles", {
          UserId: {
            type: SQL_INTEGER,
            nullable: false,
          },
          DisplayName: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    expect(() =>
      sql
        .update(table("Users").as("u"))
        .set({
          Name: col("Profiles.DisplayName"),
        })
        .from(table("Profiles").as("p"))
        .where(col("u.Id").eq(col("p.UserId")))
        .execute(),
    ).toThrow();
  });

  it("rejects three-part column references when the database does not match", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_INTEGER,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Profiles", {
          UserId: {
            type: SQL_INTEGER,
            nullable: false,
          },
          DisplayName: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    expect(() =>
      sql
        .update(table("Users").as("u"))
        .set({
          Name: col("OTHER_DB.Profiles.DisplayName"),
        })
        .from(table("DB1.Profiles"))
        .where(col("u.Id").eq(col("DB1.Profiles.UserId")))
        .execute(),
    ).toThrow();
  });

  it("resolves unambiguous one-part column references in UPDATE ... FROM", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_INTEGER,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Profiles", {
          UserId: {
            type: SQL_INTEGER,
            nullable: false,
          },
          DisplayName: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([
        [1, "Alice"],
        [2, "Bob"],
      ])
      .execute();

    sql
      .insertInto("Profiles", ["UserId", "DisplayName"])
      .values([
        [1, "Alice Unqualified"],
        [2, "Bob Unqualified"],
      ])
      .execute();

    sql
      .update(table("Users").as("u"))
      .set({
        Name: col("DisplayName"),
      })
      .from(table("Profiles").as("p"))
      .where(col("u.Id").eq(col("p.UserId")))
      .execute();

    const results = sql.select("*").from("Users").fetch();

    expect(results.rows.map((r) => r.values)).toEqual([
      [1, "Alice Unqualified"],
      [2, "Bob Unqualified"],
    ]);
  });

  it("rejects malformed column references with empty segments or extra qualifiers", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_INTEGER,
            nullable: false,
            primaryKey: true,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    for (const badRef of ["", "DB1..Name", "u..Name", "a.b.c.d"]) {
      expect(() =>
        sql
          .update(table("Users").as("u"))
          .set({
            Name: col(badRef),
          })
          .execute(),
      ).toThrow();
    }
  });
});
