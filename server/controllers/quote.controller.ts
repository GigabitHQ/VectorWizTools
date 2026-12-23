import type { Express } from "express";
import { z } from "zod";
import { storage } from "../storage";
import { insertQuoteRequestSchema } from "@shared/schema";
import { protect } from "../authMiddleware";
import { upload_quote } from "./upload.controller";
import { sendQuoteRequestNotification } from "../emailService";
import { Server as SocketIOServer } from "socket.io";
import rateLimit from "express-rate-limit";

// Public form: limit submissions per IP to curb spam and abuse of the confirmation email.
const quoteLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  message: { error: "Too many quote requests. Please try again later." }
});

// Fields an admin may change on an existing quote request.
const updateQuoteRequestSchema = z.object({
  status: z.string().min(1).max(50).optional(),
  firstName: z.string().min(1).max(200).optional(),
  lastName: z.string().min(1).max(200).optional(),
  email: z.string().email().optional(),
  projectDetails: z.string().max(20000).optional(),
  numberOfFiles: z.string().max(50).optional().nullable(),
  turnaroundTime: z.string().max(50).optional().nullable(),
}).strict();

export function registerQuoteRoutes(app: Express, io: SocketIOServer) {
  app.post("/api/quote-requests", quoteLimiter, upload_quote.array("files", 10), async (req, res) => {
    try {
      const body = req.body;
      const data = insertQuoteRequestSchema.parse({ ...body });

      const fileUrls = (req.files as Express.Multer.File[])?.map(file => {
        return `/uploads/quote-requests/${file.filename}`;
      }) || [];

      const quoteRequest = await storage.createQuoteRequest({
        ...data,
        fileUrls
      });

      sendQuoteRequestNotification({
        firstName: quoteRequest.firstName || '',
        lastName: quoteRequest.lastName || '',
        email: quoteRequest.email,
        projectDetails: quoteRequest.projectDetails,
        numberOfFiles: quoteRequest.numberOfFiles || '',
        turnaroundTime: quoteRequest.turnaroundTime || '',
        status: quoteRequest.status,
        fileUrls: quoteRequest.fileUrls || []
      }).catch(err => console.error("Failed to send quote notification in background:", err));

      io.to("admins").emit("new_quote_request", quoteRequest);

      res.json(quoteRequest);
    } catch (error) {
      console.error("Quote request error:", error);
      if (error instanceof z.ZodError) {
        return res.status(400).json({ error: "Invalid quote request data", details: error.errors });
      }
      res.status(500).json({ error: "Failed to submit quote request" });
    }
  });

  app.get("/api/quote-requests", protect, async (_req, res) => {
    try {
      const quoteRequests = await storage.getAllQuoteRequests();
      res.json(quoteRequests);
    } catch (error) {
      console.error("Failed to fetch quote requests:", error);
      res.status(500).json({ error: "Failed to fetch quote requests" });
    }
  });

  app.patch("/api/quote-requests/:id", protect, async (req, res) => {
    try {
      const id = req.params.id;
      const parsed = updateQuoteRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid quote request update", details: parsed.error.errors });
      }
      const result = await storage.updateQuoteRequest(id, parsed.data as any);
      
      // Emit update event to all admins
      io.to("admins").emit("update_quote_request", result);
      
      res.json(result);
    } catch (error: any) {
      console.error("Failed to update quote request:", error);
      res.status(500).json({ error: "Failed to update quote request" });
    }
  });

  app.delete("/api/quote-requests/:id", protect, async (req, res) => {
    try {
      const id = req.params.id;
      await storage.deleteQuoteRequest(id);
      
      // Emit delete event to all admins
      io.to("admins").emit("delete_quote_request", id);
      
      res.status(204).send();
    } catch (error: any) {
      console.error("Failed to delete quote request:", error);
      res.status(500).json({ error: "Failed to delete quote request" });
    }
  });
}
