# Personal Information Form

A compact Google-Forms-inspired questionnaire with a private admin response dashboard.

## Questions
Full name, parents' names, date of birth, mobile and optional WhatsApp/email, residential address, education/occupation, and an optional short introduction.

The public form explains that answers are stored for review and requires the respondent's consent before submission.

## Run locally
1. Use Node.js 20 or later.
2. Create a PostgreSQL database.
3. Copy `.env.example` to `.env` and set the values.
4. Run `npm install`, then `npm start`.
5. Open `http://localhost:3000` for the form and `http://localhost:3000/admin.html` for the private dashboard.

## Required environment variables
- `DATABASE_URL`: PostgreSQL connection string.
- `ADMIN_USER`: dashboard username (defaults to `admin`).
- `ADMIN_PASSWORD`: unique password of at least 16 characters.

Use HTTPS in production. Keep the database private, do not commit secrets, and restrict dashboard access by keeping the password confidential. The dashboard uses HTTP Basic authentication over HTTPS. Submissions are limited to 1,000 most recent records in the dashboard.

## Deployment
This app needs a Node.js server and PostgreSQL database. GitHub Pages alone cannot securely receive and store submissions. Configure a hosting provider and database before sharing the public form URL. No secrets belong in this repository.