'use client';

import React, { useState } from 'react';
import { createColumnHelper } from '@tanstack/react-table';
import { HiArrowDownTray, HiCog6Tooth, HiFilm } from 'react-icons/hi2';
import { useCurrentUser } from '@/common/hooks/useCurrentUser';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Chip,
  ChipGroup,
  DataTable,
  Drawer,
  EmptyState,
  IconButton,
  Input,
  Modal,
  PageHeader,
  Progress,
  ProgressRing,
  Radio,
  SegmentedControl,
  Select,
  Skeleton,
  Spinner,
  StatusBadge,
  Stepper,
  Switch,
  Tabs,
  Textarea,
  Tooltip,
} from '@/common/ui';
import { uiCatalogCopy as COPY } from '../i18n/uiCatalog.es';
import styles from '../styles/UiCatalog.module.css';
import { UiCatalogPalette } from './UiCatalogPalette';

const D = COPY.demo;

interface DemoUser {
  id: string;
  name: string;
  role: string;
}

const demoUsers: DemoUser[] = [
  { id: '1', name: 'Ana Ruiz', role: 'CLIENT' },
  { id: '2', name: 'Luis Gil', role: 'ROOT' },
  { id: '3', name: 'Marta Sol', role: 'AUDITOR' },
  { id: '4', name: 'Pablo Mar', role: 'CLIENT' },
];
const userColumns = (() => {
  const helper = createColumnHelper<DemoUser>();
  return [helper.accessor('name', { header: D.tableName }), helper.accessor('role', { header: D.tableRole })];
})();

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={styles.section} aria-labelledby={`ui-${title}`}>
      <h2 className={styles.heading} id={`ui-${title}`}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function CatalogBody() {
  const [format, setFormat] = useState<string>('vertical');
  const [selectedStyle, setSelectedStyle] = useState<string>(D.styleNames[0]);
  const [modalOpen, setModalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [roleFilter, setRoleFilter] = useState<string | null>(null);

  return (
    <>
      <Section title={COPY.sections.palette}>
        <UiCatalogPalette />
      </Section>

      <Section title={COPY.sections.actions}>
        <div className={styles.row}>
          <Button>{D.primary}</Button>
          <Button variant="secondary">{D.secondary}</Button>
          <Button variant="accent">{D.accent}</Button>
          <Button variant="ghost">{D.ghost}</Button>
          <Button variant="danger">{D.danger}</Button>
          <Button variant="link">{D.link}</Button>
        </div>
        <div className={styles.row}>
          <Button size="sm">{D.primary}</Button>
          <Button size="lg" iconStart={<HiArrowDownTray />}>
            {D.withIcon}
          </Button>
          <Button loading loadingLabel={D.loading}>
            {D.primary}
          </Button>
          <Button disabled>{D.primary}</Button>
          <IconButton aria-label={D.iconLabel} icon={<HiCog6Tooth />} />
          <IconButton aria-label={D.iconLabel} icon={<HiCog6Tooth />} variant="secondary" />
        </div>
      </Section>

      <Section title={COPY.sections.feedback}>
        <div className={styles.row}>
          {D.badgeTones.map(tone => (
            <Badge key={tone} tone={tone}>
              {tone}
            </Badge>
          ))}
        </div>
        <div className={styles.row}>
          {D.badgeTones.map(tone => (
            <Badge key={tone} tone={tone} emphasis="solid">
              {tone}
            </Badge>
          ))}
        </div>
        <div className={styles.row}>
          {D.statuses.map(([status, label]) => (
            <StatusBadge key={status} status={status} label={label} />
          ))}
        </div>
        <div className={styles.grid}>
          <Progress label={D.progress} value={64} showLabel />
          <Progress label={D.progress} showLabel tone="accent" />
          <div className={styles.row}>
            <ProgressRing label={D.progress} value={38} />
            <Spinner label={D.spinner} />
          </div>
        </div>
      </Section>

      <Section title={COPY.sections.forms}>
        <div className={styles.grid}>
          <Input label={D.title} hint={D.titleHint} required />
          <Input label={D.title} error={D.titleError} required />
          <Select label={D.voice} options={D.voices} />
          <Textarea label={D.script} placeholder={D.scriptPlaceholder} autoGrow />
        </div>
      </Section>

      <Section title={COPY.sections.selection}>
        <div className={styles.grid}>
          <div className={styles.stack}>
            <Checkbox label={D.subtitles} defaultChecked />
            <Switch label={D.music} description={D.musicHint} defaultChecked />
            <fieldset className={styles.fieldset}>
              <legend className={styles.muted}>{D.pace}</legend>
              <Radio name="ui-pace" label={D.paceSlow} defaultChecked />
              <Radio name="ui-pace" label={D.paceFast} />
            </fieldset>
          </div>
          <div className={styles.stack}>
            <SegmentedControl label={D.format} options={D.formats} value={format} onChange={setFormat} />
            <ChipGroup label={D.styles}>
              {D.styleNames.map(name => (
                <Chip key={name} selected={selectedStyle === name} onClick={() => setSelectedStyle(name)}>
                  {name}
                </Chip>
              ))}
            </ChipGroup>
          </div>
        </div>
      </Section>

      <Section title={COPY.sections.navigation}>
        <Tabs
          label={D.tabs}
          items={[
            { id: 'one', label: D.tabOne, content: <p>{D.tabOneBody}</p> },
            { id: 'two', label: D.tabTwo, content: <p>{D.tabTwoBody}</p> },
          ]}
        />
        <div className={styles.row}>
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            {D.openModal}
          </Button>
          <Button variant="secondary" onClick={() => setDrawerOpen(true)}>
            {D.openDrawer}
          </Button>
          <Tooltip label={D.tooltipText}>
            <Button variant="ghost">{D.tooltip}</Button>
          </Tooltip>
        </div>
        <Modal
          open={modalOpen}
          title={D.modalTitle}
          onClose={() => setModalOpen(false)}
          footer={<Button onClick={() => setModalOpen(false)}>{D.close}</Button>}
        >
          <p>{D.modalBody}</p>
        </Modal>
        <Drawer open={drawerOpen} title={D.drawerTitle} onClose={() => setDrawerOpen(false)}>
          <SegmentedControl label={D.format} options={D.formats} value={format} onChange={setFormat} />
        </Drawer>
      </Section>

      <Section title={COPY.sections.layout}>
        <Stepper
          label={D.steps}
          steps={D.stepNames.map((label, index) => ({
            id: label,
            label,
            state: index < 1 ? 'done' : index === 1 ? 'current' : 'upcoming',
          }))}
        />
        <div className={styles.grid}>
          <Card title={D.cardTitle} description={D.cardBody} />
          <Card variant="raised" title={D.cardTitle} description={D.cardBody} />
          <Card variant="interactive" tabIndex={0} title={D.cardTitle} description={D.cardBody} />
          <Card variant="selected" title={D.cardTitle} description={D.cardBody} />
        </div>
        <EmptyState icon={<HiFilm />} title={D.emptyTitle} description={D.emptyBody} action={<Button>{D.emptyAction}</Button>} />
        <div className={styles.stack}>
          <Skeleton lines={3} />
          <Skeleton variant="block" />
        </div>
      </Section>

      <Section title={COPY.sections.data}>
        <DataTable
          label={D.tableLabel}
          data={roleFilter ? demoUsers.filter(user => user.role === roleFilter) : demoUsers}
          columns={userColumns}
          getRowId={user => user.id}
          search={{ label: D.tableSearch }}
          chipFilter={{
            label: D.tableRole,
            value: roleFilter,
            onChange: setRoleFilter,
            options: ['CLIENT', 'ROOT', 'AUDITOR'].map(role => ({ value: role, label: role })),
          }}
          pageSize={3}
        />
      </Section>
    </>
  );
}

/** Internal catalog of every common/ui component; visible to ROOT and in development only. */
export default function UiCatalog() {
  const { data: user, isPending } = useCurrentUser();
  const allowed = process.env.NODE_ENV === 'development' || user?.role === 'ROOT';

  return (
    <div className={styles.page}>
      <PageHeader eyebrow={COPY.eyebrow} title={COPY.title} subtitle={COPY.subtitle} />
      {allowed ? (
        <CatalogBody />
      ) : (
        <p className={styles.muted} role="status">
          {isPending ? COPY.loading : COPY.restricted}
        </p>
      )}
    </div>
  );
}
