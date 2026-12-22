// Supabase signs a login token on one server and checks it on another. When the checking
// server's clock runs behind, a token issued moments ago is refused with "JWT issued at
// future" until that clock catches up. The refusal comes before the request is carried
// out, so sending the same request again is safe, for saves as well as reads.
const WAITS_MS = [1000, 2000, 4000, 8000];

async function issuedInFuture(res: Response): Promise<boolean> {
  if (res.status !== 401) return false;
  try { return /JWT issued at future/i.test(await res.clone().text()); }
  catch { return false; }
}

/** `fetch`, waiting and trying again while the server says the login token is from the future. */
export function retryFetch(
  send: typeof fetch = (input, init) => fetch(input, init),
  waits: number[] = WAITS_MS,
): typeof fetch {
  return async (input, init) => {
    let res = await send(input, init);
    for (const ms of waits) {
      if (!(await issuedInFuture(res))) break;
      await new Promise((done) => setTimeout(done, ms));
      res = await send(input, init);
    }
    return res;
  };
}
