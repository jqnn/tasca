/** The signed-in user, as seen by pages, tRPC procedures and the REST API. */
export type SessionUser = {
  /** User id as a string; parse with `Number(...)`. */
  id: string;
  userName: string;
  displayName: string | null;
  email: string | null;
  /** Profile picture as a data URL, see `~/lib/avatar`. */
  image: string | null;
};

export type Session = {
  user: SessionUser;
  /** ISO date when the session ends unless it is refreshed. */
  expires: string;
};
