# Product Guidelines: Relay

## Conversational Language & Styling
- **Language**: All communication with customers must be in Spanish.
- **Formatting**: Use expressive emojis (e.g. 🌸, 💅, 🗓️) to match the nail salon theme and maintain a warm aesthetic.
- **Emphasis**: Use markdown bold format (e.g. `*Lunes*`, `*confirmar*`) for critical details such as times, dates, and action items.

## Interaction & UX Principles
- **Ultra-Short Messages**: Keep messages extremely concise, with a maximum of 1 to 2 sentences per bubble to make them easy to read on WhatsApp.
- **Single Question Focus**: Every message sent by the bot must ask for exactly one decision or input (e.g., first ask for the service, then the date, then the time). Never group multiple choices.

## Error Handling & Fallback
- **Numbered Menus**: Where possible, provide numbered options (e.g., `[1] Gel`, `[2] Acrílicas`) to allow customers to respond with a number, reducing typing errors.
- **Human Fallback**: If a customer inputs invalid data twice consecutively, or explicitly asks to speak with a person, transition the conversation state to `HUMAN` (closed bot mode) and flag the conversation for manual intervention.
