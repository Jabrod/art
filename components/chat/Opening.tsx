/** A chat on its way. */
export const Opening = () => (
  <div role="status" aria-label="Opening the chat">
    <div className="skeleton ml-auto h-11 w-1/2 rounded-3xl" />
    <div className="skeleton mt-8 h-4 w-11/12 rounded-full" />
    <div className="skeleton mt-3 h-4 w-4/5 rounded-full" />
    <div className="skeleton mt-3 h-4 w-3/5 rounded-full" />
  </div>
)
