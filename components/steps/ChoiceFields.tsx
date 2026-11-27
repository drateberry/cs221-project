// Shared A/B + confidence fields for the first and final answer screens.
export function ChoiceFields({ optionA, optionB }: { optionA: string; optionB: string }) {
  return (
    <>
      <fieldset className="space-y-2">
        <legend className="mb-2 font-medium">What would you do?</legend>
        {(["A", "B"] as const).map((o) => (
          <label key={o} className="flex cursor-pointer items-start gap-3 rounded-md border border-gray-300 p-3 has-[:checked]:border-gray-900 has-[:checked]:bg-gray-50">
            <input type="radio" name="choice" value={o} required className="mt-1" />
            <span><strong>Option {o}:</strong> {o === "A" ? optionA : optionB}</span>
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-medium">How confident are you in that choice?</legend>
        <div className="flex items-center gap-2 text-sm">
          <span className="w-24 text-right text-gray-600">Not at all</span>
          {[1, 2, 3, 4, 5, 6, 7].map((n) => (
            <label key={n} className="flex cursor-pointer flex-col items-center">
              <input type="radio" name="confidence" value={n} required />
              <span>{n}</span>
            </label>
          ))}
          <span className="w-24 text-gray-600">Completely</span>
        </div>
      </fieldset>
    </>
  );
}
