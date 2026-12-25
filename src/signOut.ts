import { doors } from "./online";

/** Ends in the sign-in page, or in the app again if the server is away. */
export async function signOut() {
  await fetch(doors.out, { method: "POST" }).catch(() => {});
  location.replace("/");
}
