-- Add Malayalam, Tamil and Marathi to PreferredLanguage to match frontend CitizenPreferences.
ALTER TYPE "PreferredLanguage" ADD VALUE IF NOT EXISTS 'MALAYALAM';
ALTER TYPE "PreferredLanguage" ADD VALUE IF NOT EXISTS 'TAMIL';
ALTER TYPE "PreferredLanguage" ADD VALUE IF NOT EXISTS 'MARATHI';
