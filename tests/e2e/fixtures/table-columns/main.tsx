import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Table } from '$app/components/tables/Table';
import { Td } from '$app/components/tables/Td';
import { TFooter } from '$app/components/tables/TFooter';
import { type ColumnSortPayload, Th } from '$app/components/tables/Th';
import { Thead } from '$app/components/tables/Thead';
import '$app/resources/css/app.css';

const columns = [
  { id: 'number', label: 'Number', value: 'INV-1234' },
  {
    id: 'client_id',
    label: 'Client',
    value: 'A long client name that determines the natural column width',
  },
  { id: 'amount', label: 'Amount', value: '$120.00' },
];

function TableColumnsFixture() {
  const [showClient, setShowClient] = useState(true);
  const [sort, setSort] = useState('');
  const visible = columns.filter(({ id }) => showClient || id !== 'client_id');
  const path = '/api/v1/invoices';

  // Match DataTable's positional keys so removing Client reuses its cells for Amount.
  return (
    <main style={{ width: 800 }}>
      <button type="button" onClick={() => setShowClient(!showClient)}>
        Toggle client
      </button>
      <output>{sort}</output>
      <Table resizable={path}>
        <Thead>
          {visible.map(({ id, label }, index) => (
            <Th
              key={index}
              id={id}
              resizable={`${path}.${id}`}
              onColumnClick={(payload: ColumnSortPayload) =>
                setSort(payload.sort)
              }
            >
              {label}
            </Th>
          ))}
          <Th>Actions</Th>
        </Thead>
        <tbody>
          <tr>
            {visible.map(({ id, value }, index) => (
              <Td key={index} resizable={`${path}.${id}`}>
                {value}
              </Td>
            ))}
            <Td>Edit</Td>
          </tr>
        </tbody>
        <TFooter>
          {visible.map(({ id, label }, index) => (
            <Td key={index} resizable={`${path}.${id}`}>
              {label} total
            </Td>
          ))}
          <Td />
        </TFooter>
      </Table>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<TableColumnsFixture />);
