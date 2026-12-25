import express, { Request, Response } from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";
import amqp from "amqplib";

dotenv.config();
const app = express();
const PORT = process.env.AUDIT_PORT || 4003;
const MONGO_URI =
  process.env.MONGO_URI ||
  "mongodb://finsplit:finsplit_dev_password@localhost:27017/finsplit_audit?authSource=admin";
const RABBITMQ_URL = process.env.RABBITMQ_URL || "amqp://guest:guest@localhost:5672";
const QUEUE_NAME = "finsplit.events";

app.use(cors());
app.use(express.json());

const AuditLogSchema = new mongoose.Schema(
  {
    eventType: { type: String, required: true, index: true },
    groupId: { type: String, index: true },
    actorId: { type: String },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    timestamp: { type: Date, default: Date.now },
  },
  { collection: "audit_logs" }
);

const AuditLog = mongoose.model("AuditLog", AuditLogSchema);

app.get("/health", (_req: Request, res: Response) => {
  res.json({ status: "ok", service: "audit-service" });
});

app.get("/logs/:groupId", async (req: Request, res: Response) => {
  try {
    const logs = await AuditLog.find({ groupId: req.params.groupId })
      .sort({ timestamp: -1 })
      .limit(50);
    res.json({ logs });
  } catch (err) {
    console.error("Failed to fetch audit logs:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

async function startConsumer() {
  try {
    const conn = await amqp.connect(RABBITMQ_URL);
    const channel = await conn.createChannel();
    await channel.assertQueue(QUEUE_NAME, { durable: true });

    console.log(`audit-service listening on RabbitMQ queue: ${QUEUE_NAME}`);

    channel.consume(QUEUE_NAME, async (msg) => {
      if (!msg) return;
      try {
        const event = JSON.parse(msg.content.toString());
        await AuditLog.create({
          eventType: event.eventType || "unknown",
          groupId: event.groupId,
          actorId: event.actorId,
          payload: event.payload || event,
        });
        channel.ack(msg);
      } catch (err) {
        console.error("Failed to process event message:", err);
        channel.nack(msg, false, false);
      }
    });
  } catch (err) {
    console.error("RabbitMQ connection error (retrying in 5s):", err);
    setTimeout(startConsumer, 5000);
  }
}

async function main() {
  await mongoose.connect(MONGO_URI);
  console.log("audit-service connected to MongoDB");
  await startConsumer();

  app.listen(PORT, () => {
    console.log(`audit-service running on http://localhost:${PORT}`);
  });
}

main().catch((err) => {
  console.error("audit-service failed to start:", err);
  process.exit(1);
});