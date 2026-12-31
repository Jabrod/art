# Jabrod Art Studio

Chat, images, video and voice in one place, with boards to arrange them on. This is the
studio behind [art.jabrod.com/studio](https://art.jabrod.com/studio), by [Jabrod](https://jabrod.com). Apache-2.0.

## What's in it

- **Chat**: one box that makes a reply, an image, a video or a voiceover. The model menu lists every model the server
  offers, with a search, and effort and thinking for models that have them.
- **Artifacts**: pages, React apps, drawings, documents, JavaScript and Python that the assistant writes run beside the
  chat. Edit the code, copy it, download it, or send an error back to be fixed.
- **Images, Videos and Voice**: the same box on one kind, with everything you've made of it.
- **Boards**: prompts, notes, images, videos and voice wired together on an endless canvas, with undo, autosave and
  keyboard shortcuts (P I V A N E add nodes; Ctrl+D duplicates).
- **Apps**: connect Canva, Notion and others, and ask for changes in the chat. A Canva design shows beside the chat after
  every change, and is saved when you allow it.
- **Library**: every file you've uploaded or made.

## Run it

```bash
npm install
npm run dev        # http://localhost:3100/studio
npm test
npm run typecheck
```

On its own, the studio runs in **local mode**: boards and files stay in your browser (IndexedDB), and AI is off because
it needs a backend.

On Jabrod's art host, the studio uses jabrod.com's `/api/art` on the same origin. That backend holds Jabrod accounts, the
AI gateway and credits, and it isn't part of this repository. To point the studio at another backend with the same API,
set `NEXT_PUBLIC_ART_API` (`lib/store/types.ts` describes the interface).

## How it fits together

- **Same address as art.jabrod.com:** it's a Next.js app with `basePath: "/studio"` (a multi-zone). jabrod.com's app
  rewrites `art.jabrod.com/studio/**` to it.
- **`app/globals.css`:** the design system. The look of jabrod.com/art: deep blue-black surfaces, white type, orange for the action, blue for what's selected
  or focused. All movement is here too, and stops under reduced motion.
- **`lib/motion.ts`:** closing animations, layout changes that move from one state to the next (view transitions), and
  the even writing-out of replies.
- **`lib/kept.ts`:** lists already loaded, shown at once when you come back to a screen.
- **`lib/maker.ts`:** turns saved choices into settings the chosen model really has. No model is named in the code.
- **`lib/making.ts`:** media made inside a chat. The API's chats hold text, so its place in the conversation is kept in
  this browser; the files are in the Library.
- **`lib/artifacts.ts`:** finds artifacts in a reply and builds their previews. Previews run in a sandboxed frame with no
  access to the studio. React and Python previews load their libraries from esm.sh and jsDelivr.
- **`lib/artwork.ts`:** the scenes behind the home, studio and sign-in screens, one set for each kind of work: AI pictures with their real prompts, a cut of the JBD film, and the wave of a Studio voice.
- **`lib/board.ts`, `lib/useBoard.ts`:** the board document, how prompts flow along wires, undo and autosave. A save
  conflict reloads the latest version.
- **`lib/store/`:** the backend interface, with `remote` (Jabrod) and `local` (IndexedDB) versions.
- **`components/chat/`, `components/canvas/`:** the conversation and the board.
