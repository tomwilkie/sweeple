/**
 * The match relay.
 *
 * The Durable Object that sequences a room's claims lands with the relay milestone; what is
 * here is the Worker that will hold it, deployed so that the site's own deploy job has both
 * configurations to check from the first pull request.
 *
 * Nothing that needs the solver ever goes in this directory: the relay sequences square
 * indices and holds the log, and it never learns the solution (ARCH-4).
 */
export default {
  fetch(): Response {
    return new Response('The Sweeple relay takes WebSocket connections only.', {
      status: 426,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  },
};
