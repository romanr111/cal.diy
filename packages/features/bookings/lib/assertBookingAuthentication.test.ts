import type { PrismaClient } from "@calcom/prisma";
import { describe, expect, it, vi } from "vitest";
import { assertBookingAuthentication } from "./assertBookingAuthentication";

function prismaWith(eventType: unknown) {
  const findUnique = vi.fn().mockResolvedValue(eventType);
  return { prisma: { eventType: { findUnique } } as unknown as Pick<PrismaClient, "eventType">, findUnique };
}

describe("assertBookingAuthentication", () => {
  it("lets anyone book an event type that does not require authentication", async () => {
    const { prisma } = prismaWith({ bookingRequiresAuthentication: false, userId: 3, hosts: [] });
    await expect(assertBookingAuthentication({ prisma, eventTypeId: 5, userId: null })).resolves.toBeUndefined();
  });

  it("refuses an anonymous visitor with 401", async () => {
    const { prisma } = prismaWith({ bookingRequiresAuthentication: true, userId: 3, hosts: [] });
    await expect(assertBookingAuthentication({ prisma, eventTypeId: 5, userId: null })).rejects.toMatchObject({
      statusCode: 401,
    });
  });

  it("refuses a signed-in user who is neither owner nor host with 403", async () => {
    const { prisma } = prismaWith({ bookingRequiresAuthentication: true, userId: 3, hosts: [{ userId: 8 }] });
    await expect(assertBookingAuthentication({ prisma, eventTypeId: 5, userId: 4 })).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it("lets the owner and a host book", async () => {
    const { prisma } = prismaWith({ bookingRequiresAuthentication: true, userId: 3, hosts: [{ userId: 8 }] });
    await expect(assertBookingAuthentication({ prisma, eventTypeId: 5, userId: 3 })).resolves.toBeUndefined();
    await expect(assertBookingAuthentication({ prisma, eventTypeId: 5, userId: 8 })).resolves.toBeUndefined();
  });

  it("leaves a body without a numeric event type id to the booking validation", async () => {
    const { prisma, findUnique } = prismaWith(null);
    await expect(assertBookingAuthentication({ prisma, eventTypeId: undefined, userId: null })).resolves.toBeUndefined();
    expect(findUnique).not.toHaveBeenCalled();
  });
});
