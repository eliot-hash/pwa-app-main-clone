import { SplitRepository } from "./split.repository";

// A split rewires domain ownership: the split domain becomes occupied, every
// member PWA gives up its own domain, and leaving a split hands the old domain
// back when it is still free. These tests run the repository against a tiny
// in-memory stand-in for prisma so the resulting rows can be asserted directly.

type Row = Record<string, any>;

const makeDb = (seed: {
  domains?: Row[];
  apps?: Row[];
  splits?: Row[];
  items?: Row[];
}) => ({
  domains: seed.domains ?? [],
  apps: seed.apps ?? [],
  splits: seed.splits ?? [],
  items: seed.items ?? [],
});

const makePrisma = (db: ReturnType<typeof makeDb>) => {
  const withRelations = (split: Row | null) =>
    split && {
      ...split,
      items: db.items.filter((i) => i.splitId === split.id),
      domain: db.domains.find((d) => d.id === split.domainId) ?? null,
    };

  const withSplit = (domain: Row | null) =>
    domain && {
      ...domain,
      pwaSplit: db.splits.find((s) => s.domainId === domain.id) ?? null,
    };

  const addItems = (splitId: string, data: Row) => {
    for (const item of data.items?.create ?? []) {
      db.items.push({ ...item, splitId });
    }
  };

  const tx = {
    pwaSplit: {
      findUnique: async ({ where }: any) =>
        withRelations(
          db.splits.find((s) =>
            where.id ? s.id === where.id : s.domainId === where.domainId,
          ) ?? null,
        ),
      create: async ({ data }: any) => {
        const { items, ...scalars } = data;
        const split = { id: data.id ?? "split-new", ...scalars };
        db.splits.push(split);
        addItems(split.id, data);
        return withRelations(split);
      },
      update: async ({ where, data }: any) => {
        const split = db.splits.find((s) => s.id === where.id)!;
        const { items, ...scalars } = data;
        Object.assign(split, scalars);
        addItems(split.id, data);
        return withRelations(split);
      },
      delete: async ({ where }: any) => {
        db.splits = db.splits.filter((s) => s.id !== where.id);
        return null;
      },
    },
    pwaSplitItem: {
      deleteMany: async ({ where }: any) => {
        db.items = db.items.filter((i) => i.splitId !== where.splitId);
        return { count: 0 };
      },
      createMany: async ({ data }: any) => {
        db.items.push(...data);
        return { count: data.length };
      },
    },
    domain: {
      findUnique: async ({ where }: any) =>
        withSplit(db.domains.find((d) => d.id === where.id) ?? null),
      findMany: async ({ where }: any) =>
        db.domains.filter(
          (d) => d.pwaAppId && where.pwaAppId.in.includes(d.pwaAppId),
        ),
      update: async ({ where, data }: any) => {
        const domain = db.domains.find((d) => d.id === where.id)!;
        Object.assign(domain, data);
        return domain;
      },
    },
    pwaApp: {
      findUnique: async ({ where }: any) =>
        db.apps.find((a) => a.id === where.id) ?? null,
    },
  };

  return { $transaction: (fn: any) => fn(tx) } as any;
};

const domainOf = (db: ReturnType<typeof makeDb>, id: string) =>
  db.domains.find((d) => d.id === id)!;

describe("SplitRepository — domain ownership", () => {
  describe("create", () => {
    it("marks the split domain occupied and releases every member's own domain", async () => {
      const db = makeDb({
        domains: [
          { id: "d-split", hostname: "split.app", status: "active", pwaAppId: null },
          { id: "d-a", hostname: "a.app", status: "inactive", pwaAppId: "pwa-a" },
          { id: "d-b", hostname: "b.app", status: "inactive", pwaAppId: "pwa-b" },
        ],
        apps: [
          { id: "pwa-a", domainId: "d-a" },
          { id: "pwa-b", domainId: "d-b" },
        ],
      });
      const repo = new SplitRepository(makePrisma(db));

      const { touchedHosts } = await repo.create(
        {
          domainId: "d-split",
          variants: [
            { pwaId: "pwa-a", weight: 1 },
            { pwaId: "pwa-b", weight: 1 },
          ],
        } as any,
        { orgId: "org-1" },
      );

      // The split domain reads occupied, but keeps pwa_app_id null — the
      // router only falls back to the split when the host is unbound.
      expect(domainOf(db, "d-split")).toMatchObject({
        status: "inactive",
        pwaAppId: null,
      });
      // Members are fully unbound: another PWA may take these domains.
      expect(domainOf(db, "d-a")).toMatchObject({
        pwaAppId: null,
        status: "active",
      });
      expect(domainOf(db, "d-b")).toMatchObject({
        pwaAppId: null,
        status: "active",
      });
      // PwaApp.domainId is the memory of where the PWA used to live.
      expect(db.apps.map((a) => a.domainId)).toEqual(["d-a", "d-b"]);
      expect(touchedHosts.sort()).toEqual(["a.app", "b.app", "split.app"]);
    });

    it("leaves a `staging` split domain alone so the activation worker can finish", async () => {
      const db = makeDb({
        domains: [
          { id: "d-split", hostname: "split.app", status: "staging", pwaAppId: null },
        ],
        apps: [{ id: "pwa-a", domainId: null }],
      });
      const repo = new SplitRepository(makePrisma(db));

      await repo.create(
        {
          domainId: "d-split",
          variants: [{ pwaId: "pwa-a", weight: 1 }],
        } as any,
        { orgId: "org-1" },
      );

      expect(domainOf(db, "d-split").status).toBe("staging");
    });
  });

  describe("update", () => {
    const seedSplit = () =>
      makeDb({
        domains: [
          { id: "d-split", hostname: "split.app", status: "inactive", pwaAppId: null },
          { id: "d-a", hostname: "a.app", status: "active", pwaAppId: null },
          { id: "d-c", hostname: "c.app", status: "inactive", pwaAppId: "pwa-c" },
        ],
        apps: [
          { id: "pwa-a", domainId: "d-a" },
          { id: "pwa-c", domainId: "d-c" },
        ],
        splits: [
          { id: "split-1", domainId: "d-split", isDeleted: false, name: null },
        ],
        items: [{ splitId: "split-1", pwaAppId: "pwa-a", weight: 1 }],
      });

    it("releases the domain of a PWA added to the split", async () => {
      const db = seedSplit();
      const repo = new SplitRepository(makePrisma(db));

      const { touchedHosts } = await repo.update("split-1", {
        variants: [
          { pwaId: "pwa-a", weight: 1 },
          { pwaId: "pwa-c", weight: 1 },
        ],
      } as any);

      expect(domainOf(db, "d-c")).toMatchObject({
        pwaAppId: null,
        status: "active",
      });
      expect(touchedHosts).toContain("c.app");
    });

    it("gives its domain back to a PWA removed from the split", async () => {
      const db = seedSplit();
      const repo = new SplitRepository(makePrisma(db));

      const { touchedHosts } = await repo.update("split-1", {
        variants: [{ pwaId: "pwa-c", weight: 1 }],
      } as any);

      // pwa-a left: d-a was still free, so the binding comes back.
      expect(domainOf(db, "d-a")).toMatchObject({
        pwaAppId: "pwa-a",
        status: "inactive",
      });
      expect(touchedHosts).toContain("a.app");
    });

    it("does not steal back a previous domain that someone else took", async () => {
      const db = seedSplit();
      domainOf(db, "d-a").pwaAppId = "pwa-intruder";
      domainOf(db, "d-a").status = "inactive";
      const repo = new SplitRepository(makePrisma(db));

      const { touchedHosts } = await repo.update("split-1", {
        variants: [{ pwaId: "pwa-c", weight: 1 }],
      } as any);

      expect(domainOf(db, "d-a").pwaAppId).toBe("pwa-intruder");
      expect(touchedHosts).not.toContain("a.app");
    });

    it("does not steal back a previous domain that a live split now holds", async () => {
      const db = seedSplit();
      db.splits.push({ id: "split-2", domainId: "d-a", isDeleted: false });
      const repo = new SplitRepository(makePrisma(db));

      await repo.update("split-1", {
        variants: [{ pwaId: "pwa-c", weight: 1 }],
      } as any);

      expect(domainOf(db, "d-a").pwaAppId).toBeNull();
    });

    it("frees the old domain and occupies the new one on a domain move", async () => {
      const db = seedSplit();
      db.domains.push({
        id: "d-new",
        hostname: "new.app",
        status: "active",
        pwaAppId: null,
      });
      const repo = new SplitRepository(makePrisma(db));

      const { touchedHosts } = await repo.update("split-1", {
        domainId: "d-new",
      } as any);

      expect(domainOf(db, "d-split").status).toBe("active");
      expect(domainOf(db, "d-new").status).toBe("inactive");
      expect(touchedHosts.sort()).toEqual(["new.app", "split.app"]);
    });
  });

  describe("softDelete", () => {
    it("frees the split domain and restores every member's domain", async () => {
      const db = makeDb({
        domains: [
          { id: "d-split", hostname: "split.app", status: "inactive", pwaAppId: null },
          { id: "d-a", hostname: "a.app", status: "active", pwaAppId: null },
          { id: "d-b", hostname: "b.app", status: "active", pwaAppId: null },
        ],
        apps: [
          { id: "pwa-a", domainId: "d-a" },
          { id: "pwa-b", domainId: "d-b" },
        ],
        splits: [{ id: "split-1", domainId: "d-split", isDeleted: false }],
        items: [
          { splitId: "split-1", pwaAppId: "pwa-a", weight: 1 },
          { splitId: "split-1", pwaAppId: "pwa-b", weight: 1 },
        ],
      });
      const repo = new SplitRepository(makePrisma(db));

      const { touchedHosts } = await repo.softDelete("split-1");

      expect(db.splits[0].isDeleted).toBe(true);
      expect(domainOf(db, "d-split")).toMatchObject({
        status: "active",
        pwaAppId: null,
      });
      expect(domainOf(db, "d-a")).toMatchObject({
        pwaAppId: "pwa-a",
        status: "inactive",
      });
      expect(domainOf(db, "d-b")).toMatchObject({
        pwaAppId: "pwa-b",
        status: "inactive",
      });
      expect(touchedHosts.sort()).toEqual(["a.app", "b.app", "split.app"]);
    });

    it("leaves a member without a domain when its previous one was taken", async () => {
      const db = makeDb({
        domains: [
          { id: "d-split", hostname: "split.app", status: "inactive", pwaAppId: null },
          { id: "d-a", hostname: "a.app", status: "inactive", pwaAppId: "pwa-other" },
        ],
        apps: [{ id: "pwa-a", domainId: "d-a" }],
        splits: [{ id: "split-1", domainId: "d-split", isDeleted: false }],
        items: [{ splitId: "split-1", pwaAppId: "pwa-a", weight: 1 }],
      });
      const repo = new SplitRepository(makePrisma(db));

      const { touchedHosts } = await repo.softDelete("split-1");

      expect(domainOf(db, "d-a").pwaAppId).toBe("pwa-other");
      expect(touchedHosts).toEqual(["split.app"]);
    });

    it("keeps a `staging` restored domain in staging", async () => {
      const db = makeDb({
        domains: [
          { id: "d-split", hostname: "split.app", status: "inactive", pwaAppId: null },
          { id: "d-a", hostname: "a.app", status: "staging", pwaAppId: null },
        ],
        apps: [{ id: "pwa-a", domainId: "d-a" }],
        splits: [{ id: "split-1", domainId: "d-split", isDeleted: false }],
        items: [{ splitId: "split-1", pwaAppId: "pwa-a", weight: 1 }],
      });
      const repo = new SplitRepository(makePrisma(db));

      await repo.softDelete("split-1");

      expect(domainOf(db, "d-a")).toMatchObject({
        pwaAppId: "pwa-a",
        status: "staging",
      });
    });
  });
});
