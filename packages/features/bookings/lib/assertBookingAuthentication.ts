import { HttpError } from "@calcom/lib/http-error";
import type { PrismaClient } from "@calcom/prisma";

/**
 * Salon patch: the web booking endpoint ignored `bookingRequiresAuthentication`, which only API v2
 * enforced. Staff-only event types (breaks, holds, staff variants) must not be bookable by visitors.
 * Only the owner or a host of the event type may book it; team admins are not covered.
 */
export async function assertBookingAuthentication({
  prisma,
  eventTypeId,
  userId,
}: {
  prisma: Pick<PrismaClient, "eventType">;
  eventTypeId: unknown;
  userId?: number | null;
}) {
  if (typeof eventTypeId !== "number") return;

  const eventType = await prisma.eventType.findUnique({
    where: { id: eventTypeId },
    select: { bookingRequiresAuthentication: true, userId: true, hosts: { select: { userId: true } } },
  });
  if (!eventType?.bookingRequiresAuthentication) return;

  if (!userId) {
    throw new HttpError({ statusCode: 401, message: "This event type can only be booked by its owner or hosts." });
  }
  const isOwnerOrHost = eventType.userId === userId || eventType.hosts.some((host) => host.userId === userId);
  if (!isOwnerOrHost) {
    throw new HttpError({ statusCode: 403, message: "This event type can only be booked by its owner or hosts." });
  }
}
