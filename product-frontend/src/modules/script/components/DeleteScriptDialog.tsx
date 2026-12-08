'use client';

import { Button, Modal } from '@/common/ui';

const COPY = {
  title: '¿Borrar este guion?',
  description: 'Se borran sus versiones y su chat. Los videos que lo usan conservan su texto.',
  cancel: 'Cancelar',
  confirm: 'Borrar',
};

/** Confirmation before deleting a script from the workshop. */
export function DeleteScriptDialog({
  open,
  deleting,
  onClose,
  onConfirm,
}: {
  open: boolean;
  deleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      open={open}
      size="sm"
      title={COPY.title}
      description={COPY.description}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {COPY.cancel}
          </Button>
          <Button variant="danger" loading={deleting} onClick={onConfirm}>
            {COPY.confirm}
          </Button>
        </>
      }
    >
      {null}
    </Modal>
  );
}
