/** The account service's calls that only an operator may make; the service refuses others. */
import type { Credits, Product } from "@couch-crawl/protocol";
import { AccountApi, type Booking } from "../account/api";
import type { UtcWindow } from "./hours";

export interface Opening {
  /** Weekly windows in UTC. */
  windows: UtcWindow[];
  /** Weekly windows in UTC in which the operator is free to host. */
  hosting: UtcWindow[];
  /** UTC dates such as `2027-01-01`. */
  closed: string[];
  /** Sessions that may run at the same time. */
  capacity: number;
}

export interface OperatorBooking extends Booking {
  email: string;
}

export class OperatorApi extends AccountApi {
  opening(): Promise<Opening> {
    return this.call("GET", "/operator/opening");
  }

  async setOpening(opening: Opening): Promise<void> {
    await this.call("PUT", "/operator/opening", opening);
  }

  async bookings(): Promise<OperatorBooking[]> {
    return (await this.call<{ bookings: OperatorBooking[] }>("GET", "/operator/bookings")).bookings;
  }

  /** A request is confirmed: it is booked, or awaits payment. */
  confirm(booking: string): Promise<Booking> {
    return this.call("POST", "/operator/confirm", { booking });
  }

  decline(booking: string): Promise<Booking> {
    return this.call("POST", "/operator/decline", { booking });
  }

  markPaid(booking: string): Promise<Booking> {
    return this.call("POST", "/operator/paid", { booking });
  }

  moveAny(id: string, start: string): Promise<Booking> {
    return this.call("PUT", `/operator/bookings/${encodeURIComponent(id)}`, { start });
  }

  cancelAny(id: string): Promise<Booking> {
    return this.call("DELETE", `/operator/bookings/${encodeURIComponent(id)}`);
  }

  /** Gives (positive) or takes back (negative) credits; answers with what the account has then. */
  grant(email: string, product: Product, change: number): Promise<{ credits: Credits }> {
    return this.call("POST", "/operator/credits", { email, product, change });
  }
}
