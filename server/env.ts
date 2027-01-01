/** Every value is optional: a missing one must turn a feature off, not break the page. */
export interface Env {
  DB?: D1Database;
  SLACK_WEBHOOK_URL?: string;
  SLACK_SIGNING_SECRET?: string;
  SLACK_USER_ID?: string;
  ACCESS_TEAM_DOMAIN?: string;
  ACCESS_AUD?: string;
}
