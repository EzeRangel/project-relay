# Initial Concept

Relay is a WhatsApp-first AI receptionist for appointment-based businesses.

# Product Guide: Relay

## Product Vision
Relay is a WhatsApp-first AI receptionist tailored for small, owner-operated businesses—starting with **Nail Salons**. The goal is to reduce no-show rates, automate confirmations, and streamline appointment booking directly from WhatsApp, saving business owners hours of manual work.

## Target Audience
- **Nail Salons**: Owner-operated or small salons focusing on nail care treatments, with simple scheduling requirements and a need for a lightweight booking system.

## Key Features (MVP)
1. **Automated Appointment Confirmations**: Automatically send WhatsApp messages asking customers to confirm or cancel appointments. Update the database state immediately based on their response.
2. **Automated Appointment Reminders**: Scheduled queue-based reminders (via Cron jobs) sent to customers 24 hours prior to their appointments to minimize no-shows.
3. **Interactive Slot Reservation**: A deterministic, conversation-based flow that guides users through selecting services, dates, and times, checking real-time availability.

## Conversational Tone and Style
- **Empathetic & Warm**: The virtual receptionist interacts with a friendly, personal, and hospitable tone, replicating the welcoming experience of a boutique nail salon.

## Core Integrations
- **Kapso API**: Primary messaging service provider for WhatsApp integration.
