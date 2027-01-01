/** Every value is optional: a missing one must turn a feature off, not break the page. */
export interface Env {
  DB?: D1Database;
  SLACK_WEBHOOK_URL?: string;
  SLACK_HEALTH_WEBHOOK_URL?: string;
  SLACK_SIGNING_SECRET?: string;
  SLACK_USER_ID?: string;
  SLACK_BOT_TOKEN?: string;
  SLACK_CHANNEL_ID?: string;
  PI1_TOKEN?: string;
  PI2_TOKEN?: string;
  SPOTIFY_CLIENT_ID?: string;
  SPOTIFY_CLIENT_SECRET?: string;
  SPOTIFY_REFRESH_TOKEN?: string;
  STRAVA_CLIENT_ID?: string;
  STRAVA_CLIENT_SECRET?: string;
  STRAVA_REFRESH_TOKEN?: string;
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
}
