'use client';

import React, { useState } from 'react';
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table';
import { Button } from './Button';
import { Chip, ChipGroup } from './Chip';
import { Input } from './Input';
import styles from './DataTable.module.css';

/** Optional per-column metadata: `{ meta: { className: styles.mono } }`. */
export interface DataTableColumnMeta {
  className?: string;
}

export interface DataTableChipFilter {
  label: string;
  options: readonly { value: string; label: string }[];
  /** `null` means "all". */
  value: string | null;
  onChange: (value: string | null) => void;
  allLabel?: string;
}

/** Pagination owned by the server; the table only renders the controls. */
export interface DataTableServerPagination {
  page: number;
  pageCount: number;
  summary?: React.ReactNode;
  onPrevious: () => void;
  onNext: () => void;
}

export interface DataTableProps<T> {
  /** Accessible name, rendered as a visually hidden caption. */
  label: string;
  data: readonly T[];
  // TanStack column helpers infer a different value type per column.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  columns: ColumnDef<T, any>[];
  getRowId?: (row: T) => string;
  loading?: boolean;
  loadingMessage?: string;
  emptyMessage?: string;
  /** Client-side text search over every column. */
  search?: { label: string; placeholder?: string };
  chipFilter?: DataTableChipFilter;
  /** Client-side page size; ignored when `serverPagination` is given. */
  pageSize?: number;
  serverPagination?: DataTableServerPagination;
  previousLabel?: string;
  nextLabel?: string;
  pageLabel?: (page: number, pageCount: number) => string;
}

const defaultPageLabel = (page: number, pageCount: number) => `Página ${page} de ${pageCount}`;

/** Shared table for ROOT users and auditor logs: search, chip filters and pagination. */
export function DataTable<T>({
  label,
  data,
  columns,
  getRowId,
  loading = false,
  loadingMessage = 'Cargando…',
  emptyMessage = 'Sin resultados.',
  search,
  chipFilter,
  pageSize,
  serverPagination,
  previousLabel = 'Anterior',
  nextLabel = 'Siguiente',
  pageLabel = defaultPageLabel,
}: DataTableProps<T>) {
  const [globalFilter, setGlobalFilter] = useState('');
  const clientPaging = !serverPagination && pageSize !== undefined;

  const table = useReactTable({
    data: data as T[],
    columns,
    getRowId,
    state: { globalFilter },
    onGlobalFilterChange: setGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    ...(clientPaging
      ? { getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageIndex: 0, pageSize } } }
      : {}),
  });

  const rows = table.getRowModel().rows;
  const columnCount = table.getVisibleLeafColumns().length;
  const pager = serverPagination
    ? {
        page: serverPagination.page,
        pageCount: Math.max(1, serverPagination.pageCount),
        canPrevious: serverPagination.page > 1,
        canNext: serverPagination.page < serverPagination.pageCount,
        previous: serverPagination.onPrevious,
        next: serverPagination.onNext,
      }
    : clientPaging
      ? {
          page: table.getState().pagination.pageIndex + 1,
          pageCount: Math.max(1, table.getPageCount()),
          canPrevious: table.getCanPreviousPage(),
          canNext: table.getCanNextPage(),
          previous: () => table.previousPage(),
          next: () => table.nextPage(),
        }
      : null;

  return (
    <div className={styles.root}>
      {(search || chipFilter) && (
        <div className={styles.toolbar}>
          {search && (
            <div className={styles.search}>
              <Input
                type="search"
                label={search.label}
                hideLabel
                placeholder={search.placeholder ?? search.label}
                value={globalFilter}
                onChange={event => setGlobalFilter(event.target.value)}
              />
            </div>
          )}
          {chipFilter && (
            <ChipGroup label={chipFilter.label}>
              <Chip selected={chipFilter.value === null} onClick={() => chipFilter.onChange(null)}>
                {chipFilter.allLabel ?? 'Todos'}
              </Chip>
              {chipFilter.options.map(option => (
                <Chip
                  key={option.value}
                  selected={chipFilter.value === option.value}
                  onClick={() => chipFilter.onChange(option.value)}
                >
                  {option.label}
                </Chip>
              ))}
            </ChipGroup>
          )}
        </div>
      )}

      <div className={styles.scroll}>
        <table className={styles.table} aria-busy={loading || undefined}>
          <caption className={styles.caption}>{label}</caption>
          <thead>
            {table.getHeaderGroups().map(group => (
              <tr key={group.id}>
                {group.headers.map(header => (
                  <th key={header.id} scope="col">
                    {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {loading || rows.length === 0 ? (
              <tr>
                <td colSpan={columnCount} className={styles.message}>
                  {loading ? loadingMessage : emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map(row => (
                <tr key={row.id}>
                  {row.getVisibleCells().map(cell => (
                    <td key={cell.id} className={(cell.column.columnDef.meta as DataTableColumnMeta | undefined)?.className}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pager && (
        <nav className={styles.pagination} aria-label={`${label}: paginación`}>
          <span className={styles.pageInfo}>
            {pageLabel(pager.page, pager.pageCount)}
            {serverPagination?.summary ? <> · {serverPagination.summary}</> : null}
          </span>
          <Button variant="secondary" size="sm" disabled={!pager.canPrevious} onClick={pager.previous}>
            {previousLabel}
          </Button>
          <Button variant="secondary" size="sm" disabled={!pager.canNext} onClick={pager.next}>
            {nextLabel}
          </Button>
        </nav>
      )}
    </div>
  );
}
