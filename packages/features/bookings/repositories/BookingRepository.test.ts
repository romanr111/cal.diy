import type { PrismaClient } from "@calcom/prisma";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BookingRepository } from "./BookingRepository";

describe("BookingRepository", () => {
  let repository: BookingRepository;
  let mockPrismaClient: {
    $queryRaw: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    vi.clearAllMocks();

    mockPrismaClient = {
      $queryRaw: vi.fn(),
    };

    repository = new BookingRepository(mockPrismaClient as unknown as PrismaClient);
  });

  describe("findAllExistingBookingsForEventTypeBetween", () => {
    const range = { startDate: new Date("2026-12-14T08:00:00Z"), endDate: new Date("2026-12-14T09:00:00Z") };

    function mockFindMany() {
      const findMany = vi.fn().mockResolvedValue([]);
      repository = new BookingRepository({ booking: { findMany } } as unknown as PrismaClient);
      return findMany;
    }

    it("blocks the host on every event type while a pending request holds the slot", async () => {
      const findMany = mockFindMany();

      await repository.findAllExistingBookingsForEventTypeBetween({
        ...range,
        eventTypeId: 7,
        userIdAndEmailMap: new Map([[3, "host@example.test"]]),
      });

      const pendingQuery = findMany.mock.calls
        .map(([args]) => args.where)
        .find((where) => where.status?.in?.[0] === "PENDING");
      expect(pendingQuery.eventType).toEqual({
        requiresConfirmation: true,
        requiresConfirmationWillBlockSlot: true,
      });
      expect(pendingQuery.OR).toEqual([{ eventTypeId: 7 }, { userId: { in: [3] } }]);
    });

    it("still looks for pending requests of the host when no event type is given", async () => {
      const findMany = mockFindMany();

      await repository.findAllExistingBookingsForEventTypeBetween({
        ...range,
        userIdAndEmailMap: new Map([[3, "host@example.test"]]),
      });

      const pendingQuery = findMany.mock.calls
        .map(([args]) => args.where)
        .find((where) => where.status?.in?.[0] === "PENDING");
      expect(pendingQuery.OR).toEqual([{ userId: { in: [3] } }]);
    });
  });

  describe("getTotalBookingDuration", () => {
    it("should return total minutes from the database result", async () => {
      mockPrismaClient.$queryRaw.mockResolvedValue([{ totalMinutes: 120 }]);

      const result = await repository.getTotalBookingDuration({
        eventId: 52,
        startDate: new Date("2026-01-01"),
        endDate: new Date("2026-12-31"),
      });

      expect(result).toBe(120);
      expect(mockPrismaClient.$queryRaw).toHaveBeenCalledTimes(1);
    });

    it("should return 0 when totalMinutes is null", async () => {
      mockPrismaClient.$queryRaw.mockResolvedValue([{ totalMinutes: null }]);

      const result = await repository.getTotalBookingDuration({
        eventId: 52,
        startDate: new Date("2026-01-01"),
        endDate: new Date("2026-12-31"),
      });

      expect(result).toBe(0);
    });

    it("should call query when rescheduleUid is provided", async () => {
      mockPrismaClient.$queryRaw.mockResolvedValue([{ totalMinutes: 90 }]);

      const result = await repository.getTotalBookingDuration({
        eventId: 52,
        startDate: new Date("2026-01-01"),
        endDate: new Date("2026-12-31"),
        rescheduleUid: "existing-booking-uid",
      });

      expect(result).toBe(90);
      expect(mockPrismaClient.$queryRaw).toHaveBeenCalledTimes(1);
    });
  });
});
