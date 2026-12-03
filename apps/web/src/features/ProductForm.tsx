import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';

interface ProductFormProps {
  onSubmit: (url: string) => Promise<void>;
}

export function ProductForm({ onSubmit }: ProductFormProps) {
  const [url, setUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await onSubmit(url);
      setUrl('');
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to track product');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        void handleSubmit(e);
      }}
      className="rounded-xl border border-slate-800 bg-slate-900/70 p-4"
      aria-label="Track new marketplace product"
    >
      <label htmlFor="product-url" className="block text-sm font-medium text-slate-200">
        Track Amazon India or Flipkart URL
      </label>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row">
        <input
          id="product-url"
          type="url"
          required
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.amazon.in/dp/B0EXAMPLE1"
          className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {submitting ? 'Adding...' : 'Track Product'}
        </button>
      </div>
      {formError ? (
        <p role="alert" className="mt-2 text-xs text-rose-400">
          {formError}
        </p>
      ) : null}
    </form>
  );
}
