import nodemailer from "nodemailer";
import { env } from "../config/env.js";

let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter | null {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
    return null;
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS
      }
    });
  }
  return transporter;
}

export async function sendEmail(options: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ delivered: boolean; mode: "smtp" | "logged" }> {
  const mailer = getTransporter();
  if (!mailer) {
    if (env.NODE_ENV !== "test") {
      console.log(`[EmailService:DevFallback] To=${options.to} | Subject=${options.subject}`);
    }
    return { delivered: false, mode: "logged" };
  }

  try {
    await mailer.sendMail({
      from: `"ParkSmart AI" <${env.SMTP_USER}>`,
      to: options.to,
      subject: options.subject,
      html: options.html
    });
    return { delivered: true, mode: "smtp" };
  } catch (err) {
    console.error("[EmailService] Failed to send email:", err);
    return { delivered: false, mode: "logged" };
  }
}
