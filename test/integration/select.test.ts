import { describe, it, expect } from "vitest";
import {
  createTestMySqlSql,
  createTestPostgresSql,
  freshEngine,
} from "../utils/engineHelpers.ts";
import {
  and,
  avg,
  col,
  count,
  max,
  min,
  or,
  sum,
  table,
  val,
} from "../../src/ast/dsl.ts";
import {
  SQL_DECIMAL,
  SQL_INTEGER,
  SQL_VARCHAR,
} from "../../src/types/SqlType.ts";
import { createTableTestSpec } from "../utils/buildSchema.ts";

function createUsersWithAges(ages: (number | null)[]) {
  const sql = createTestPostgresSql();

  sql.createDatabase("DB1").execute();
  sql.useDatabase("DB1").execute();

  sql
    .createTable(
      ...createTableTestSpec("Users", {
        Age: {
          type: SQL_INTEGER,
          nullable: true,
        },
      }),
    )
    .execute();

  if (ages.length > 0) {
    sql
      .insertInto("Users", ["Age"])
      .values(ages.map((age) => [age]))
      .execute();
  }

  return sql;
}

describe("Integration::select", () => {
  it("executes select * queries end-to-end", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();

    sql.useDatabase("DB1").execute();

    sql.begin().execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
          },
          Name: {
            type: SQL_VARCHAR,
            nullable: false,
          },
        }),
      )
      .execute();

    sql.commit().execute();

    sql.begin().execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([
        [1, "Alice"],
        [2, "Bob"],
      ])
      .execute();

    sql.commit().execute();

    const results = sql.select("*").from("Users").execute();

    expect(results!.rows).toEqual([
      {
        index: 0,
        values: [1, "Alice"],
      },
      {
        index: 1,
        values: [2, "Bob"],
      },
    ]);
  });

  it("executes projected select queries end-to-end", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();

    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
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

    const results = sql
      .select([col("Name")])
      .from("Users")
      .execute();

    expect(results!.rows).toEqual([
      {
        index: 0,
        values: ["Alice"],
      },
      {
        index: 1,
        values: ["Bob"],
      },
    ]);
  });

  it("executes where filtering end-to-end", () => {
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
      .insertInto("Users", ["Age"])
      .values([[10], [20], [30]])
      .execute();

    const results = sql
      .select("*")
      .from("Users")
      .where(col("Age").gt(15))
      .execute();

    expect(results!.rows).toEqual([
      {
        index: 1,
        values: [20],
      },
      {
        index: 2,
        values: [30],
      },
    ]);
  });

  it("executes logical and predicates end-to-end", () => {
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
          Score: {
            type: SQL_DECIMAL,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Age", "Score"])
      .values([
        [10, 100],
        [20, 100],
        [20, 50],
      ])
      .execute();

    const results = sql
      .select("*")
      .from("Users")
      .where(and(col("Age").eq(20), col("Score").eq(100)))
      .execute();

    expect(results!.rows).toEqual([
      {
        index: 1,
        values: [20, 100],
      },
    ]);
  });

  it("executes logical and predicates end-to-end", () => {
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
          Score: {
            type: SQL_DECIMAL,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Age", "Score"])
      .values([
        [10, 100],
        [20, 100],
        [20, 50],
      ])
      .execute();

    const results = sql
      .select("*")
      .from("Users")
      .where(and(col("Age").eq(20), col("Score").eq(100)))
      .execute();

    expect(results!.rows).toEqual([
      {
        index: 1,
        values: [20, 100],
      },
    ]);
  });

  it("executes logical or predicates end-to-end", () => {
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
      .insertInto("Users", ["Age"])
      .values([[10], [20], [30]])
      .execute();

    const results = sql
      .select("*")
      .from("Users")
      .where(or(col("Age").eq(10), col("Age").eq(30)))
      .execute();

    expect(results!.rows).toEqual([
      {
        index: 0,
        values: [10],
      },
      {
        index: 2,
        values: [30],
      },
    ]);
  });

  it("resolves identifiers case-insensitively end-to-end", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();

    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          UserId: {
            type: SQL_DECIMAL,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["UserId"])
      .values([[1]])
      .execute();

    const results = sql
      .select([col("userid")])
      .from("users")
      .execute();

    expect(results!.rows).toEqual([
      {
        index: 0,
        values: [1],
      },
    ]);
  });

  it("produces deterministic execution results", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();

    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id"])
      .values([[1], [2]])
      .execute();

    const first = sql.select("*").from("Users").execute();

    const second = sql.select("*").from("Users").execute();

    expect(first).toEqual(second);
  });

  it("does not mutate committed state during select execution", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();

    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_DECIMAL,
            nullable: false,
          },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id"])
      .values([[1]])
      .execute();

    const before = sql.select("*").from("Users").execute();

    sql.select("*").from("Users").execute();

    const after = sql.select("*").from("Users").execute();

    expect(before).toEqual(after);
  });

  it("binds star projection columns to the correct positions", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: {
            type: SQL_INTEGER,
            nullable: false,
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
        ...createTableTestSpec("Orders", {
          Id: {
            type: SQL_INTEGER,
            nullable: false,
          },
          UserId: {
            type: SQL_INTEGER,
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
      .insertInto("Orders", ["Id", "UserId"])
      .values([[10, 1]])
      .execute();

    const result = sql
      .select("*")
      .from("Users")
      .as("u")
      .innerJoin(table("Orders").as("o"))
      .on(col("u.Id").eq(col("o.UserId")))
      .execute();

    expect(result!.rows).toEqual([
      {
        index: 0,
        values: [1, "Alice", 10, 1],
      },
    ]);
  });

  it("executes an inner join using the join predicate", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: { type: SQL_INTEGER, nullable: false },
          Name: { type: SQL_VARCHAR, nullable: false },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Orders", {
          Id: { type: SQL_INTEGER, nullable: false },
          UserId: { type: SQL_INTEGER, nullable: false },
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
      .insertInto("Orders", ["Id", "UserId"])
      .values([
        [10, 1],
        [11, 3],
      ])
      .execute();

    const result = sql
      .select([col("u.Name"), col("o.Id")])
      .from(table("Users").as("u"))
      .innerJoin(table("Orders").as("o"))
      .on(col("u.Id").eq(col("o.UserId")))
      .execute();

    expect(result!.rows).toEqual([{ index: 0, values: ["Alice", 10] }]);
  });

  it("supports qualified columns from both sides of an inner join", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: { type: SQL_INTEGER, nullable: false },
          Name: { type: SQL_VARCHAR, nullable: false },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Orders", {
          Id: { type: SQL_INTEGER, nullable: false },
          UserId: { type: SQL_INTEGER, nullable: false },
        }),
      )
      .execute();

    sql
      .insertInto("Users", ["Id", "Name"])
      .values([[1, "Alice"]])
      .execute();

    sql
      .insertInto("Orders", ["Id", "UserId"])
      .values([[10, 1]])
      .execute();

    const result = sql
      .select([col("u.Id"), col("u.Name"), col("o.Id"), col("o.UserId")])
      .from(table("Users").as("u"))
      .innerJoin(table("Orders").as("o"))
      .on(col("u.Id").eq(col("o.UserId")))
      .execute();

    expect(result!.rows).toEqual([{ index: 0, values: [1, "Alice", 10, 1] }]);
  });

  it("returns multiple rows from an inner join", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: { type: SQL_INTEGER, nullable: false },
          Name: { type: SQL_VARCHAR, nullable: false },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Orders", {
          Id: { type: SQL_INTEGER, nullable: false },
          UserId: { type: SQL_INTEGER, nullable: false },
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
      .insertInto("Orders", ["Id", "UserId"])
      .values([
        [10, 1],
        [20, 2],
      ])
      .execute();

    const result = sql
      .select([col("u.Name"), col("o.Id")])
      .from(table("Users").as("u"))
      .innerJoin(table("Orders").as("o"))
      .on(col("u.Id").eq(col("o.UserId")))
      .execute();

    expect(result!.rows).toEqual([
      { index: 0, values: ["Alice", 10] },
      { index: 1, values: ["Bob", 20] },
    ]);
  });

  it("executes multiple joins in sequence", () => {
    const sql = createTestPostgresSql();

    sql.createDatabase("DB1").execute();
    sql.useDatabase("DB1").execute();

    sql
      .createTable(
        ...createTableTestSpec("Users", {
          Id: { type: SQL_INTEGER, nullable: false },
          Name: { type: SQL_VARCHAR, nullable: false },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Orders", {
          Id: { type: SQL_INTEGER, nullable: false },
          UserId: { type: SQL_INTEGER, nullable: false },
        }),
      )
      .execute();

    sql
      .createTable(
        ...createTableTestSpec("Items", {
          Id: { type: SQL_INTEGER, nullable: false },
          OrderId: { type: SQL_INTEGER, nullable: false },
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
      .insertInto("Orders", ["Id", "UserId"])
      .values([
        [10, 1],
        [20, 2],
      ])
      .execute();

    sql
      .insertInto("Items", ["Id", "OrderId"])
      .values([
        [100, 10],
        [200, 20],
        [300, 999],
      ])
      .execute();

    const result = sql
      .select([col("u.Name"), col("o.Id"), col("i.Id")])
      .from(table("Users").as("u"))
      .innerJoin(table("Orders").as("o"))
      .on(col("u.Id").eq(col("o.UserId")))
      .innerJoin(table("Items").as("i"))
      .on(col("o.Id").eq(col("i.OrderId")))
      .execute();

    expect(result!.rows).toEqual([
      { index: 0, values: ["Alice", 10, 100] },
      { index: 1, values: ["Bob", 20, 200] },
    ]);
  });

  describe("derived tables", () => {
    it("allows duplicate column names in a PostgreSQL derived table", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: {
              type: SQL_INTEGER,
              nullable: false,
            },
            Age: {
              type: SQL_INTEGER,
              nullable: false,
            },
          }),
        )
        .execute();

      sql
        .insertInto("Users", ["Id", "Age"])
        .values([[1, 25]])
        .execute();

      expect(() =>
        sql
          .select("*")
          .from(
            sql
              .select([col("Id").as("a"), col("Age").as("a")])
              .from("Users")
              .as("d"),
          )
          .execute(),
      ).not.toThrow();
    });

    it("rejects duplicate column names in a MySQL derived table", () => {
      const sql = createTestMySqlSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: {
              type: SQL_INTEGER,
              nullable: false,
            },
            Age: {
              type: SQL_INTEGER,
              nullable: false,
            },
          }),
        )
        .execute();

      sql
        .insertInto("Users", ["Id", "Age"])
        .values([[1, 25]])
        .execute();

      expect(() =>
        sql
          .select("*")
          .from(
            sql
              .select([col("Id").as("a"), col("Age").as("a")])
              .from("Users")
              .as("d"),
          )
          .execute(),
      ).toThrow(/duplicate/i);
    });

    it("projects duplicate-named columns from a derived table", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: {
              type: SQL_INTEGER,
              nullable: false,
            },
            Age: {
              type: SQL_INTEGER,
              nullable: false,
            },
          }),
        )
        .execute();

      sql
        .insertInto("Users", ["Id", "Age"])
        .values([[1, 25]])
        .execute();

      const result = sql
        .select("*")
        .from(
          sql
            .select([col("d.Id").as("a"), col("d.Age").as("a")])
            .from("Users")
            .as("d"),
        )
        .execute();

      expect(result!.columns).toEqual([
        {
          name: "a",
          type: SQL_INTEGER,
          nullable: false,
        },
        {
          name: "a",
          type: SQL_INTEGER,
          nullable: false,
        },
      ]);

      expect(result!.rows).toEqual([
        {
          index: 0,
          values: [1, 25],
        },
      ]);
    });

    it("rejects an ambiguous reference to a duplicate-named derived column", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: {
              type: SQL_INTEGER,
              nullable: false,
            },
            Age: {
              type: SQL_INTEGER,
              nullable: false,
            },
          }),
        )
        .execute();

      sql
        .insertInto("Users", ["Id", "Age"])
        .values([[1, 25]])
        .execute();

      expect(() =>
        sql
          .select([col("d.a")])
          .from(
            sql
              .select([col("a.Id").as("a")])
              .from("Users")
              .as("a"),
          )
          .as("d")
          .execute(),
      ).not.toThrow();

      expect(() =>
        sql
          .select([col("d.a")])
          .from(
            sql
              .select([col("a.Id").as("a"), col("Age").as("a")])
              .from("Users")
              .as("a"),
          )
          .as("d")
          .execute(),
      ).toThrow(/ambiguous/i);
    });

    it("does not expose an inner relation alias outside a derived table", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: {
              type: SQL_INTEGER,
              nullable: false,
            },
          }),
        )
        .execute();

      expect(() =>
        sql
          .select([col("d.a")])
          .from(
            sql
              .select([col("a.Id").as("a")])
              .from("Users")
              .as("a"),
          )
          .as("d")
          .execute(),
      ).not.toThrow();

      expect(() =>
        sql
          .select([col("u.Id")])
          .from(
            sql
              .select([col("u.Id").as("Id")])
              .from("Users")
              .as("u"),
          )
          .as("a")
          .execute(),
      ).toThrow(/No relation binding matches given relation name/i);
    });
  });

  describe("joins", () => {
    it("resolves an aliased join as a single outer relation", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: {
              type: SQL_INTEGER,
              nullable: false,
            },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Orders", {
            Id: {
              type: SQL_INTEGER,
              nullable: false,
            },
            UserId: {
              type: SQL_INTEGER,
              nullable: false,
            },
          }),
        )
        .execute();

      expect(() =>
        sql
          .select([col("a.UserId")])
          .from(table("Users").as("u"))
          .innerJoin(table("Orders").as("o"))
          .on(col("u.Id").eq(col("o.UserId")))
          .as("a")
          .execute(),
      ).not.toThrow();

      expect(() =>
        sql
          .select([col("o.Id")])
          .from(table("Users").as("u"))
          .innerJoin(table("Orders").as("o"))
          .on(col("u.Id").eq(col("o.UserId")))
          .as("a")
          .execute(),
      ).toThrow(/No relation binding matches given relation name/i);

      expect(() =>
        sql
          .select([col("a.Id")])
          .from(table("Users").as("u"))
          .innerJoin(table("Orders").as("o"))
          .on(col("u.Id").eq(col("o.UserId")))
          .as("a")
          .execute(),
      ).toThrow(/ambiguous/i);
    });
  });

  describe("cross-database table references", () => {
    it("selects from a table in another database", () => {
      const engine = freshEngine();
      const sql = createTestPostgresSql(engine);

      sql.createDatabase("DB1").execute();
      sql.createDatabase("DB2").execute();

      sql.useDatabase("DB2").execute();

      sql
        .createTable(
          ...createTableTestSpec("T1", {
            Id: {
              type: SQL_INTEGER,
              nullable: false,
            },
          }),
        )
        .execute();

      sql
        .insertInto("T1", ["Id"])
        .values([[42]])
        .execute();

      // Select from DB2 while DB1 is the current database.
      sql.useDatabase("DB1").execute();

      const result = sql.select("*").from("DB2.T1").execute();

      expect(result).toBeDefined();
      expect(result!.rows.map((row) => row.values)).toEqual([[42]]);
    });
  });

  describe("left join", () => {
    it("executes a left join and preserves unmatched left rows", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Orders", {
            Id: { type: SQL_INTEGER, nullable: false },
            UserId: { type: SQL_INTEGER, nullable: false },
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
        .insertInto("Orders", ["Id", "UserId"])
        .values([[10, 1]])
        .execute();

      const result = sql
        .select([col("u.Name"), col("o.Id")])
        .from(table("Users").as("u"))
        .leftJoin(table("Orders").as("o"))
        .on(col("u.Id").eq(col("o.UserId")))
        .execute();

      expect(result!.rows).toEqual([
        { index: 0, values: ["Alice", 10] },
        { index: 1, values: ["Bob", null] },
      ]);
    });

    it("preserves left rows when the right relation is empty", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Orders", {
            Id: { type: SQL_INTEGER, nullable: false },
            UserId: { type: SQL_INTEGER, nullable: false },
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

      const result = sql
        .select([col("u.Id"), col("u.Name"), col("o.Id"), col("o.UserId")])
        .from(table("Users").as("u"))
        .leftJoin(table("Orders").as("o"))
        .on(col("u.Id").eq(col("o.UserId")))
        .execute();

      expect(result!.rows).toEqual([
        { index: 0, values: [1, "Alice", null, null] },
        { index: 1, values: [2, "Bob", null, null] },
      ]);
    });

    it("returns multiple matching rows for a left join", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Orders", {
            Id: { type: SQL_INTEGER, nullable: false },
            UserId: { type: SQL_INTEGER, nullable: false },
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
        .insertInto("Orders", ["Id", "UserId"])
        .values([
          [10, 1],
          [11, 1],
          [12, 1],
        ])
        .execute();

      const result = sql
        .select([col("u.Name"), col("o.Id")])
        .from(table("Users").as("u"))
        .leftJoin(table("Orders").as("o"))
        .on(col("u.Id").eq(col("o.UserId")))
        .execute();

      expect(result!.rows).toEqual([
        { index: 0, values: ["Alice", 10] },
        { index: 1, values: ["Alice", 11] },
        { index: 2, values: ["Alice", 12] },
        { index: 3, values: ["Bob", null] },
      ]);
    });

    it("preserves left rows when no right rows match", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Orders", {
            Id: { type: SQL_INTEGER, nullable: false },
            UserId: { type: SQL_INTEGER, nullable: false },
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
        .insertInto("Orders", ["Id", "UserId"])
        .values([
          [10, 99],
          [11, 98],
        ])
        .execute();

      const result = sql
        .select([col("u.Name"), col("o.Id"), col("o.UserId")])
        .from(table("Users").as("u"))
        .leftJoin(table("Orders").as("o"))
        .on(col("u.Id").eq(col("o.UserId")))
        .execute();

      expect(result!.rows).toEqual([
        { index: 0, values: ["Alice", null, null] },
        { index: 1, values: ["Bob", null, null] },
      ]);
    });

    it("returns no rows when the left relation is empty", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Orders", {
            Id: { type: SQL_INTEGER, nullable: false },
            UserId: { type: SQL_INTEGER, nullable: false },
          }),
        )
        .execute();

      sql
        .insertInto("Orders", ["Id", "UserId"])
        .values([
          [10, 1],
          [11, 2],
        ])
        .execute();

      const result = sql
        .select([col("u.Id"), col("o.Id")])
        .from(table("Users").as("u"))
        .leftJoin(table("Orders").as("o"))
        .on(col("u.Id").eq(col("o.UserId")))
        .execute();

      expect(result!.rows).toEqual([]);
    });

    it("materializes nullable right-side columns when using a left join in CTAS", () => {
      const sql = createTestPostgresSql();
      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Orders", {
            Id: { type: SQL_INTEGER, nullable: false },
            UserId: { type: SQL_INTEGER, nullable: false },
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
        .insertInto("Orders", ["Id", "UserId"])
        .values([[10, 1]])
        .execute();

      sql
        .createTable("UserOrders")
        .as(
          sql
            .select([
              col("u.Id").as("UserId"),
              col("u.Name").as("UserName"),
              col("o.Id").as("OrderId"),
            ])
            .from(table("Users").as("u"))
            .leftJoin(table("Orders").as("o"))
            .on(col("u.Id").eq(col("o.UserId"))),
        )
        .execute();

      const result = sql.select("*").from("UserOrders").fetch();

      expect(result!.columns).toEqual([
        { name: "UserId", type: { kind: "integer" }, nullable: false },
        { name: "UserName", type: { kind: "varchar" }, nullable: false },
        { name: "OrderId", type: { kind: "integer" }, nullable: true },
      ]);

      expect(result!.rows).toEqual([
        { index: 0, values: [1, "Alice", 10] },
        { index: 1, values: [2, "Bob", null] },
      ]);
    });
  });

  describe("right join", () => {
    it("preserves matched and unmatched right rows", () => {
      const sql = createTestPostgresSql();
      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Orders", {
            Id: { type: SQL_INTEGER, nullable: false },
            UserId: { type: SQL_INTEGER, nullable: false },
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
        .insertInto("Orders", ["Id", "UserId"])
        .values([
          [10, 1],
          [11, 3],
        ])
        .execute();

      const result = sql
        .select([col("u.Name"), col("o.Id")])
        .from(table("Users").as("u"))
        .rightJoin(table("Orders").as("o"))
        .on(col("u.Id").eq(col("o.UserId")))
        .execute();

      expect(result!.rows).toEqual([
        { index: 0, values: ["Alice", 10] },
        { index: 1, values: [null, 11] },
      ]);
    });

    it("preserves right rows when the left relation is empty", () => {
      const sql = createTestPostgresSql();
      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Orders", {
            Id: { type: SQL_INTEGER, nullable: false },
            UserId: { type: SQL_INTEGER, nullable: false },
          }),
        )
        .execute();

      sql
        .insertInto("Orders", ["Id", "UserId"])
        .values([
          [10, 1],
          [11, 2],
        ])
        .execute();

      const result = sql
        .select([col("u.Name"), col("o.Id")])
        .from(table("Users").as("u"))
        .rightJoin(table("Orders").as("o"))
        .on(col("u.Id").eq(col("o.UserId")))
        .execute();

      expect(result!.rows).toEqual([
        { index: 0, values: [null, 10] },
        { index: 1, values: [null, 11] },
      ]);
    });

    it("returns multiple rows when multiple left rows match a right row", () => {
      const sql = createTestPostgresSql();
      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Orders", {
            Id: { type: SQL_INTEGER, nullable: false },
            UserId: { type: SQL_INTEGER, nullable: false },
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
        .insertInto("Orders", ["Id", "UserId"])
        .values([
          [10, 1],
          [11, 1],
        ])
        .execute();

      const result = sql
        .select([col("u.Name"), col("o.Id")])
        .from(table("Users").as("u"))
        .rightJoin(table("Orders").as("o"))
        .on(col("u.Id").eq(col("o.UserId")))
        .execute();

      expect(result!.rows).toEqual([
        { index: 0, values: ["Alice", 10] },
        { index: 1, values: ["Alice", 11] },
      ]);
    });

    it("preserves right rows when no rows match", () => {
      const sql = createTestPostgresSql();
      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Orders", {
            Id: { type: SQL_INTEGER, nullable: false },
            UserId: { type: SQL_INTEGER, nullable: false },
          }),
        )
        .execute();

      sql
        .insertInto("Users", ["Id", "Name"])
        .values([[1, "Alice"]])
        .execute();

      sql
        .insertInto("Orders", ["Id", "UserId"])
        .values([
          [10, 3],
          [11, 4],
        ])
        .execute();

      const result = sql
        .select([col("u.Name"), col("o.Id")])
        .from(table("Users").as("u"))
        .rightJoin(table("Orders").as("o"))
        .on(col("u.Id").eq(col("o.UserId")))
        .execute();

      expect(result!.rows).toEqual([
        { index: 0, values: [null, 10] },
        { index: 1, values: [null, 11] },
      ]);
    });

    it("returns no rows when the right relation is empty", () => {
      const sql = createTestPostgresSql();
      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Orders", {
            Id: { type: SQL_INTEGER, nullable: false },
            UserId: { type: SQL_INTEGER, nullable: false },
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

      const result = sql
        .select([col("u.Name"), col("o.Id")])
        .from(table("Users").as("u"))
        .rightJoin(table("Orders").as("o"))
        .on(col("u.Id").eq(col("o.UserId")))
        .execute();

      expect(result!.rows).toEqual([]);
    });
  });

  describe("full join", () => {
    it("preserves matched rows and unmatched rows from both sides", () => {
      const sql = createTestPostgresSql();
      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Orders", {
            Id: { type: SQL_INTEGER, nullable: false },
            UserId: { type: SQL_INTEGER, nullable: false },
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
        .insertInto("Orders", ["Id", "UserId"])
        .values([
          [10, 1],
          [11, 3],
        ])
        .execute();

      const result = sql
        .select([col("u.Id"), col("u.Name"), col("o.Id")])
        .from(table("Users").as("u"))
        .fullJoin(table("Orders").as("o"))
        .on(col("u.Id").eq(col("o.UserId")))
        .execute();

      expect(result!.rows).toEqual([
        { index: 0, values: [1, "Alice", 10] },
        { index: 1, values: [2, "Bob", null] },
        { index: 2, values: [null, null, 11] },
      ]);
    });

    it("preserves left rows when the right relation is empty", () => {
      const sql = createTestPostgresSql();
      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Orders", {
            Id: { type: SQL_INTEGER, nullable: false },
            UserId: { type: SQL_INTEGER, nullable: false },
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

      const result = sql
        .select([col("u.Id"), col("u.Name"), col("o.Id")])
        .from(table("Users").as("u"))
        .fullJoin(table("Orders").as("o"))
        .on(col("u.Id").eq(col("o.UserId")))
        .execute();

      expect(result!.rows).toEqual([
        { index: 0, values: [1, "Alice", null] },
        { index: 1, values: [2, "Bob", null] },
      ]);
    });

    it("preserves right rows when the left relation is empty", () => {
      const sql = createTestPostgresSql();
      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Orders", {
            Id: { type: SQL_INTEGER, nullable: false },
            UserId: { type: SQL_INTEGER, nullable: false },
          }),
        )
        .execute();

      sql
        .insertInto("Orders", ["Id", "UserId"])
        .values([
          [10, 1],
          [11, 2],
        ])
        .execute();

      const result = sql
        .select([col("u.Id"), col("u.Name"), col("o.Id")])
        .from(table("Users").as("u"))
        .fullJoin(table("Orders").as("o"))
        .on(col("u.Id").eq(col("o.UserId")))
        .execute();

      expect(result!.rows).toEqual([
        { index: 0, values: [null, null, 10] },
        { index: 1, values: [null, null, 11] },
      ]);
    });

    it("returns multiple rows for multiple matching rows", () => {
      const sql = createTestPostgresSql();
      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Orders", {
            Id: { type: SQL_INTEGER, nullable: false },
            UserId: { type: SQL_INTEGER, nullable: false },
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
        .insertInto("Orders", ["Id", "UserId"])
        .values([
          [10, 1],
          [11, 1],
          [12, 2],
        ])
        .execute();

      const result = sql
        .select([col("u.Name"), col("o.Id")])
        .from(table("Users").as("u"))
        .fullJoin(table("Orders").as("o"))
        .on(col("u.Id").eq(col("o.UserId")))
        .execute();

      expect(result!.rows).toEqual([
        { index: 0, values: ["Alice", 10] },
        { index: 1, values: ["Alice", 11] },
        { index: 2, values: ["Bob", 12] },
      ]);
    });

    it("returns no rows when both relations are empty", () => {
      const sql = createTestPostgresSql();
      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Orders", {
            Id: { type: SQL_INTEGER, nullable: false },
            UserId: { type: SQL_INTEGER, nullable: false },
          }),
        )
        .execute();

      const result = sql
        .select([col("u.Name"), col("o.Id")])
        .from(table("Users").as("u"))
        .fullJoin(table("Orders").as("o"))
        .on(col("u.Id").eq(col("o.UserId")))
        .execute();

      expect(result!.rows).toEqual([]);
    });
  });

  describe("cross join", () => {
    it("returns the Cartesian product of both relations", () => {
      const sql = createTestPostgresSql();
      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Categories", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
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
        .insertInto("Categories", ["Id", "Name"])
        .values([
          [10, "A"],
          [20, "B"],
          [30, "C"],
        ])
        .execute();

      const result = sql
        .select([col("u.Name"), col("c.Name")])
        .from(table("Users").as("u"))
        .crossJoin(table("Categories").as("c"))
        .execute();

      expect(result!.rows).toEqual([
        { index: 0, values: ["Alice", "A"] },
        { index: 1, values: ["Alice", "B"] },
        { index: 2, values: ["Alice", "C"] },
        { index: 3, values: ["Bob", "A"] },
        { index: 4, values: ["Bob", "B"] },
        { index: 5, values: ["Bob", "C"] },
      ]);
    });

    it("returns no rows when either relation is empty", () => {
      const sql = createTestPostgresSql();
      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Categories", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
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

      const result = sql
        .select([col("u.Name"), col("c.Name")])
        .from(table("Users").as("u"))
        .crossJoin(table("Categories").as("c"))
        .execute();

      expect(result!.rows).toEqual([]);
    });

    it("returns one row for each pair when both relations contain one row", () => {
      const sql = createTestPostgresSql();
      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .createTable(
          ...createTableTestSpec("Categories", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .insertInto("Users", ["Id", "Name"])
        .values([[1, "Alice"]])
        .execute();

      sql
        .insertInto("Categories", ["Id", "Name"])
        .values([[10, "A"]])
        .execute();

      const result = sql
        .select([col("u.Name"), col("c.Name")])
        .from(table("Users").as("u"))
        .crossJoin(table("Categories").as("c"))
        .execute();

      expect(result!.rows).toEqual([{ index: 0, values: ["Alice", "A"] }]);
    });
  });

  describe("qualified column references", () => {
    it("resolves three-part column references in SELECT and JOIN ON clauses", () => {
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
          [1, "Alice Query"],
          [2, "Bob Query"],
        ])
        .execute();

      const results = sql
        .select([col("DB1.u.Id"), col("DB1.p.DisplayName")])
        .from(table("DB1.Users").as("u"))
        .innerJoin(table("DB1.Profiles").as("p"))
        .on(col("DB1.u.Id").eq(col("DB1.p.UserId")))
        .where(col("DB1.u.Id").eq(1))
        .fetch();

      expect(results.rows.map((r) => r.values)).toEqual([[1, "Alice Query"]]);
    });

    it("rejects mismatched database names in SELECT JOIN predicates", () => {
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
          .select([col("OTHER_DB.u.Id")])
          .from(table("DB1.Users").as("u"))
          .innerJoin(table("DB1.Profiles").as("p"))
          .on(col("DB1.u.Id").eq(col("DB1.p.UserId")))
          .fetch(),
      ).toThrow();
    });
  });

  describe("aggregate projections", () => {
    it("executes COUNT(*) end-to-end", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: {
              type: SQL_INTEGER,
              nullable: false,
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

      const results = sql
        .select([count("*")])
        .from("Users")
        .execute();

      expect(results!.rows).toEqual([
        {
          index: 0,
          values: [3],
        },
      ]);
    });

    it("executes COUNT(*) with WHERE filtering", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Age: {
              type: SQL_INTEGER,
              nullable: false,
            },
          }),
        )
        .execute();

      sql
        .insertInto("Users", ["Age"])
        .values([[10], [20], [30]])
        .execute();

      const results = sql
        .select([count("*")])
        .from("Users")
        .where(col("Age").gt(15))
        .execute();

      expect(results!.rows).toEqual([
        {
          index: 0,
          values: [2],
        },
      ]);
    });

    it("returns zero for COUNT(*) over an empty table", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: {
              type: SQL_INTEGER,
              nullable: false,
            },
          }),
        )
        .execute();

      const results = sql
        .select([count("*")])
        .from("Users")
        .execute();

      expect(results!.rows).toEqual([
        {
          index: 0,
          values: [0],
        },
      ]);
    });

    it("supports aliases on aggregate projections", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: {
              type: SQL_INTEGER,
              nullable: false,
            },
          }),
        )
        .execute();

      sql
        .insertInto("Users", ["Id"])
        .values([[1], [2]])
        .execute();

      const results = sql
        .select([count("*").as("Total")])
        .from("Users")
        .execute();

      expect(results!.rows).toEqual([
        {
          index: 0,
          values: [2],
        },
      ]);

      expect(results!.columns).toEqual([
        expect.objectContaining({
          name: "Total",
          type: SQL_INTEGER,
          nullable: false,
        }),
      ]);
    });

    it("uses the aggregate name when no alias is provided", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: {
              type: SQL_INTEGER,
              nullable: false,
            },
          }),
        )
        .execute();

      sql
        .insertInto("Users", ["Id"])
        .values([[1], [2]])
        .execute();

      const results = sql
        .select([count("*")])
        .from("Users")
        .execute();

      expect(results!.columns).toEqual([
        expect.objectContaining({
          name: "count(*)",
          type: SQL_INTEGER,
          nullable: false,
        }),
      ]);
    });

    it("executes COUNT(column) end-to-end", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Age: {
              type: SQL_INTEGER,
              nullable: true,
            },
          }),
        )
        .execute();

      sql
        .insertInto("Users", ["Age"])
        .values([[10], [null], [30]])
        .execute();

      const results = sql
        .select([count(col("Age"))])
        .from("Users")
        .execute();

      expect(results!.rows).toEqual([
        {
          index: 0,
          values: [2],
        },
      ]);
    });

    it("executes COUNT(column) with all NULL values", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Age: {
              type: SQL_INTEGER,
              nullable: true,
            },
          }),
        )
        .execute();

      sql
        .insertInto("Users", ["Age"])
        .values([[null], [null]])
        .execute();

      const results = sql
        .select([count(col("Age"))])
        .from("Users")
        .execute();

      expect(results!.rows).toEqual([
        {
          index: 0,
          values: [0],
        },
      ]);
    });

    it("executes COUNT of a literal expression", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: {
              type: SQL_INTEGER,
              nullable: false,
            },
          }),
        )
        .execute();

      sql
        .insertInto("Users", ["Id"])
        .values([[1], [2], [3]])
        .execute();

      const results = sql
        .select([count("hello")])
        .from("Users")
        .execute();

      expect(results!.rows).toEqual([
        {
          index: 0,
          values: [3],
        },
      ]);
    });

    it("executes addition after COUNT(column)", () => {
      const sql = createUsersWithAges([10, null, 30]);

      const results = sql
        .select([count(col("Age")).add(1)])
        .from("Users")
        .execute();

      expect(results!.rows).toEqual([{ index: 0, values: [3] }]);
    });

    it("executes addition with COUNT(column) on the right", () => {
      const sql = createUsersWithAges([10, null, 30]);

      const results = sql
        .select([val(1).add(count(col("Age")))])
        .from("Users")
        .execute();

      expect(results!.rows).toEqual([{ index: 0, values: [3] }]);
    });

    it("executes subtraction with an aggregate expression", () => {
      const sql = createUsersWithAges([10, null, 30]);

      const results = sql
        .select([count(col("Age")).subtract(1)])
        .from("Users")
        .execute();

      expect(results!.rows).toEqual([{ index: 0, values: [1] }]);
    });

    it("executes multiplication with an aggregate expression", () => {
      const sql = createUsersWithAges([10, null, 30]);

      const results = sql
        .select([count(col("Age")).multiply(2)])
        .from("Users")
        .execute();

      expect(results!.rows).toEqual([{ index: 0, values: [4] }]);
    });

    it("executes division with an aggregate expression", () => {
      const sql = createUsersWithAges([10, null, 30]);

      const results = sql
        .select([count(col("Age")).divide(2)])
        .from("Users")
        .execute();

      expect(results!.rows).toEqual([{ index: 0, values: [1] }]);
    });

    it("executes modulo with an aggregate expression", () => {
      const sql = createUsersWithAges([10, null, 30]);

      const results = sql
        .select([count(col("Age")).mod(2)])
        .from("Users")
        .execute();

      expect(results!.rows).toEqual([{ index: 0, values: [0] }]);
    });

    it("executes COUNT over a computed expression", () => {
      const sql = createUsersWithAges([10, null, 30]);

      const results = sql
        .select([count(col("Age").add(1))])
        .from("Users")
        .execute();

      expect(results!.rows).toEqual([{ index: 0, values: [2] }]);
    });

    it("executes aggregate arithmetic over an empty table", () => {
      const sql = createUsersWithAges([]);

      const results = sql
        .select([count(col("Age")).add(1)])
        .from("Users")
        .execute();

      expect(results!.rows).toEqual([{ index: 0, values: [1] }]);
    });

    it("executes aggregate arithmetic with COUNT on the right over an empty table", () => {
      const sql = createUsersWithAges([]);

      const results = sql
        .select([val(1).add(count(col("Age")))])
        .from("Users")
        .execute();

      expect(results!.rows).toEqual([{ index: 0, values: [1] }]);
    });

    it("rejects a row-dependent scalar operand alongside an aggregate", () => {
      const sql = createUsersWithAges([10, null, 30]);

      expect(() =>
        sql
          .select([count(col("Age")).add(col("Age"))])
          .from("Users")
          .execute(),
      ).toThrow();
    });

    it("rejects a row-dependent scalar operand after an aggregate binary expression", () => {
      const sql = createUsersWithAges([10, null, 30]);

      expect(() =>
        sql
          .select([count(col("Age")).add(1).add(col("Age"))])
          .from("Users")
          .execute(),
      ).toThrow();
    });

    it("executes SUM over positive, negative, and NULL values end-to-end", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Age: { type: SQL_INTEGER, nullable: true },
          }),
        )
        .execute();

      sql
        .insertInto("Users", ["Id", "Age"])
        .values([
          [1, 10],
          [2, -4],
          [3, null],
          [4, 14],
        ])
        .execute();

      const result = sql
        .select([sum(col("Age"))])
        .from("Users")
        .execute();

      expect(result!.rows).toEqual([{ index: 0, values: [20] }]);
    });

    it("executes SUM with WHERE filtering", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Age: { type: SQL_INTEGER, nullable: true },
          }),
        )
        .execute();

      sql
        .insertInto("Users", ["Id", "Age"])
        .values([
          [1, 10],
          [2, 20],
          [3, 30],
          [4, 40],
        ])
        .execute();

      const result = sql
        .select([sum(col("Age"))])
        .from("Users")
        .where(col("Age").gte(20))
        .execute();

      expect(result!.rows).toEqual([{ index: 0, values: [90] }]);
    });

    it("returns null for SUM when all values are NULL", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Age: { type: SQL_INTEGER, nullable: true },
          }),
        )
        .execute();

      sql
        .insertInto("Users", ["Id", "Age"])
        .values([
          [1, null],
          [2, null],
        ])
        .execute();

      const result = sql
        .select([sum(col("Age"))])
        .from("Users")
        .execute();

      expect(result!.rows).toEqual([{ index: 0, values: [null] }]);
    });

    it("returns null for SUM over an empty table", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Age: { type: SQL_INTEGER, nullable: true },
          }),
        )
        .execute();

      const result = sql
        .select([sum(col("Age"))])
        .from("Users")
        .execute();

      expect(result!.rows).toEqual([{ index: 0, values: [null] }]);
    });

    it("executes arithmetic composed with SUM", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Age: { type: SQL_INTEGER, nullable: true },
          }),
        )
        .execute();

      sql
        .insertInto("Users", ["Id", "Age"])
        .values([
          [1, 10],
          [2, null],
          [3, 30],
        ])
        .execute();

      const result = sql
        .select([sum(col("Age")).divide(2).add(5)])
        .from("Users")
        .execute();

      expect(result!.rows).toEqual([{ index: 0, values: [25] }]);
    });

    it("evaluates multiple SUM expressions and COUNT independently with column metadata", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Age: { type: SQL_INTEGER, nullable: true },
          }),
        )
        .execute();

      sql
        .insertInto("Users", ["Id", "Age"])
        .values([
          [1, 10],
          [2, null],
          [3, 30],
        ])
        .execute();

      const result = sql
        .select([
          sum(col("Age")).as("age_sum"),
          sum(col("Age").multiply(2)).as("double_sum"),
          count(col("Age")).as("age_count"),
        ])
        .from("Users")
        .execute();

      expect(result!.rows).toEqual([{ index: 0, values: [40, 80, 2] }]);
      expect(result!.columns).toMatchObject([
        { name: "age_sum", type: SQL_INTEGER, nullable: true },
        { name: "double_sum", type: SQL_INTEGER, nullable: true },
        { name: "age_count", type: SQL_INTEGER, nullable: false },
      ]);
    });

    it("rejects SUM on a non-numeric column end-to-end", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Users", {
            Id: { type: SQL_INTEGER, nullable: false },
            Name: { type: SQL_VARCHAR, nullable: false },
          }),
        )
        .execute();

      sql
        .insertInto("Users", ["Id", "Name"])
        .values([[1, "Alice"]])
        .execute();

      expect(() =>
        sql
          .select([sum(col("Name"))])
          .from("Users")
          .execute(),
      ).toThrow();
    });

    it("executes SUM over a multi-column computed expression end-to-end", () => {
      const sql = createTestPostgresSql();

      sql.createDatabase("DB1").execute();
      sql.useDatabase("DB1").execute();

      sql
        .createTable(
          ...createTableTestSpec("Orders", {
            Id: { type: SQL_INTEGER, nullable: false },
            Price: { type: SQL_INTEGER, nullable: true },
            Quantity: { type: SQL_INTEGER, nullable: true },
          }),
        )
        .execute();

      sql
        .insertInto("Orders", ["Id", "Price", "Quantity"])
        .values([
          [1, 10, 2],
          [2, 5, null],
          [3, 4, 3],
        ])
        .execute();

      const result = sql
        .select([sum(col("Price").multiply(col("Quantity"))).as("line_total")])
        .from("Orders")
        .execute();

      expect(result!.rows).toEqual([{ index: 0, values: [32] }]);
    });

    it("propagates NULL when adding NULL to SUM on either side", () => {
      const sql = createUsersWithAges([10, 20]);

      const leftNull = sql
        .select([
          val(null)
            .add(sum(col("Age")))
            .as("left_null"),
        ])
        .from("Users")
        .execute();

      const rightNull = sql
        .select([sum(col("Age")).add(val(null)).as("right_null")])
        .from("Users")
        .execute();

      expect(leftNull!.rows).toEqual([{ index: 0, values: [null] }]);
      expect(leftNull!.columns).toMatchObject([{ nullable: true }]);

      expect(rightNull!.rows).toEqual([{ index: 0, values: [null] }]);
      expect(rightNull!.columns).toMatchObject([{ nullable: true }]);
    });

    it("returns a single null row when WHERE filters out all rows for SUM", () => {
      const sql = createUsersWithAges([10, 20, 30]);

      const result = sql
        .select([sum(col("Age"))])
        .from("Users")
        .where(col("Age").gt(100))
        .execute();

      expect(result!.rows).toEqual([{ index: 0, values: [null] }]);
    });

    it("uses explicit alias for SUM output column name", () => {
      const sql = createUsersWithAges([10, 20]);

      const result = sql
        .select([sum(col("Age")).as("total_age")])
        .from("Users")
        .execute();

      expect(result!.columns).toMatchObject([
        { name: "total_age", nullable: true },
      ]);
    });

    it("evaluates MIN, MAX, and AVG over Users ages", () => {
      const sql = createUsersWithAges([10, 20, 30]);

      const minResult = sql
        .select([min(col("Age")).as("min_age")])
        .from("Users")
        .execute();
      const maxResult = sql
        .select([max(col("Age")).as("max_age")])
        .from("Users")
        .execute();
      const avgResult = sql
        .select([avg(col("Age")).as("avg_age")])
        .from("Users")
        .execute();

      expect(minResult!.rows).toEqual([{ index: 0, values: [10] }]);
      expect(maxResult!.rows).toEqual([{ index: 0, values: [30] }]);
      expect(avgResult!.rows).toEqual([{ index: 0, values: [20] }]);
    });

    it("composes MIN, MAX, AVG, and COUNT in arithmetic expressions", () => {
      const sql = createUsersWithAges([10, 20, 30]);

      const minPlusMax = sql
        .select([
          min(col("Age"))
            .add(max(col("Age")))
            .as("min_plus_max"),
        ])
        .from("Users")
        .execute();
      const avgTimesTwo = sql
        .select([avg(col("Age")).multiply(2).as("avg_times_two")])
        .from("Users")
        .execute();
      const avgPlusCount = sql
        .select([avg(col("Age")).add(count("*")).as("avg_plus_count")])
        .from("Users")
        .execute();

      expect(minPlusMax!.rows).toEqual([{ index: 0, values: [40] }]);
      expect(avgTimesTwo!.rows).toEqual([{ index: 0, values: [40] }]);
      expect(avgPlusCount!.rows).toEqual([{ index: 0, values: [23] }]);
    });

    it("evaluates AVG with a WHERE filter", () => {
      const sql = createUsersWithAges([10, 20, 30]);

      const result = sql
        .select([avg(col("Age")).as("filtered_avg")])
        .from("Users")
        .where(col("Age").gt(18))
        .execute();

      expect(result!.rows).toEqual([{ index: 0, values: [25] }]);
    });

    it("divides by non-NULL count rather than total rows in AVG", () => {
      const sql = createUsersWithAges([10, null, 20, 30]);

      const result = sql
        .select([avg(col("Age")).as("avg_age")])
        .from("Users")
        .execute();

      expect(result!.rows).toEqual([{ index: 0, values: [20] }]);
    });

    it("returns null for empty table or all-NULL Age column with MIN, MAX, and AVG", () => {
      const emptySql = createUsersWithAges([]);

      expect(
        emptySql
          .select([min(col("Age"))])
          .from("Users")
          .execute()!.rows,
      ).toEqual([{ index: 0, values: [null] }]);
      expect(
        emptySql
          .select([max(col("Age"))])
          .from("Users")
          .execute()!.rows,
      ).toEqual([{ index: 0, values: [null] }]);
      expect(
        emptySql
          .select([avg(col("Age"))])
          .from("Users")
          .execute()!.rows,
      ).toEqual([{ index: 0, values: [null] }]);

      const allNullSql = createUsersWithAges([null, null]);

      expect(
        allNullSql
          .select([min(col("Age"))])
          .from("Users")
          .execute()!.rows,
      ).toEqual([{ index: 0, values: [null] }]);
      expect(
        allNullSql
          .select([max(col("Age"))])
          .from("Users")
          .execute()!.rows,
      ).toEqual([{ index: 0, values: [null] }]);
      expect(
        allNullSql
          .select([avg(col("Age"))])
          .from("Users")
          .execute()!.rows,
      ).toEqual([{ index: 0, values: [null] }]);
    });
  });
});
