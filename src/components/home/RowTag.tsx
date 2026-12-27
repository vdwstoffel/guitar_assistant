/** The REVISE / NOW label in front of a row; fixed width, so the titles line up across books. */
export default function RowTag({ role, muted = false }: { role: "revise" | "now"; muted?: boolean }) {
  return (
    <span
      className={`text-[10px] uppercase tracking-wide w-14 text-center py-0.5 rounded shrink-0 ${
        role === "now" ? "bg-blue-900/60 text-blue-200" : "bg-gray-700 text-gray-200"
      } ${muted ? "opacity-50" : ""}`}
    >
      {role === "now" ? "Now" : "Revise"}
    </span>
  );
}
