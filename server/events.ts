import { EventEmitter } from "node:events";
import type { Response } from "express";
import type { ServerEvent } from "../shared/types.js";

export class CompanyEventBus {
  private readonly emitter = new EventEmitter();
  private readonly clients = new Set<Response>();

  addClient(response: Response): void {
    this.clients.add(response);
    response.on("close", () => this.clients.delete(response));
  }

  closeClients(): void {
    for (const client of this.clients) client.end();
    this.clients.clear();
  }

  emit(type: string, payload: unknown): void {
    const event: ServerEvent = {
      type,
      payload,
      timestamp: new Date().toISOString()
    };
    this.emitter.emit(type, event);
    const line = `data: ${JSON.stringify(event)}\n\n`;
    for (const client of this.clients) {
      client.write(line);
    }
  }

  on(type: string, listener: (event: ServerEvent) => void): () => void {
    this.emitter.on(type, listener);
    return () => this.emitter.off(type, listener);
  }
}
