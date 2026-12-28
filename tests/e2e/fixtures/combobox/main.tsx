import type { User } from '@docuninja/builder2.0';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ComboboxAsync } from '$app/components/forms/Combobox';
import { TaxCategorySelector } from '$app/components/tax-rates/TaxCategorySelector';
import { SignatorySelector } from '$app/pages/documents/pages/blueprints/builder/Elements';
import '$app/resources/css/app.css';

const params = new URLSearchParams(location.search);

function Signatories() {
  const [selection, setSelection] = useState('');
  const [creating, setCreating] = useState(false);

  return (
    <>
      <SignatorySelector
        value={undefined}
        results={[
          {
            value: 'reviewer',
            type: 'user',
            label: 'Internal Reviewer',
            entity: { id: 'reviewer' } as User,
          },
        ]}
        signatories={[
          { id: 'contact|existing', type: 'contact', color: 'blue' },
          {
            id: 'imported',
            type: 'contact',
            color: 'red',
            metadata: { contact_key: 'assigned' },
          },
        ]}
        onSelect={(id, type, entity, metadata) =>
          setSelection(JSON.stringify({ id, type, entity, metadata }))
        }
        setCreateDialogOpen={setCreating}
      />
      <output>{selection}</output>
      {creating && <div role="dialog">Create client</div>}
    </>
  );
}

function Vendors() {
  const [id, setId] = useState(params.get('vendor'));

  return (
    <>
      <ComboboxAsync
        endpoint={new URL('/api/v1/vendors?per_page=500', location.origin).href}
        inputOptions={{ value: id }}
        entryOptions={{ id: 'id', label: 'name', value: 'id' }}
        sortBy="name|asc"
        exclude={['excluded']}
        onChange={(entry) => setId(entry.resource.id)}
        onDismiss={() => setId(null)}
      />
      <output>{id}</output>
    </>
  );
}

function Fixture() {
  const [category, setCategory] = useState<string | null>(null);

  switch (params.get('selector')) {
    case 'signatories':
      return <Signatories />;
    case 'vendors':
      return <Vendors />;
    default:
      return (
        <>
          <TaxCategorySelector
            value={category}
            onChange={(entry) => setCategory(String(entry.value))}
          />
          <output>{category}</output>
        </>
      );
  }
}

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={new QueryClient()}>
    <main className="m-8 max-w-lg">
      <Fixture />
    </main>
  </QueryClientProvider>
);
