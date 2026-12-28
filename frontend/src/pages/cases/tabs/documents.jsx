import { useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { api, downloadFile, errorMessage } from '../../../api/client';
import { useApi } from '../../../lib/useApi';
import { useToast } from '../../../context/ToastContext';
import { Button, EmptyState, ErrorState, Field, FileInput, FormStrip, Panel, Spinner, Table, Td, Th, Tr } from '../../../components/ui';
import { fmtBytes, fmtDateTime, officerName } from '../../../lib/format';
import { FILE_TYPES, MAX_FILE_SIZE } from './files';

export function DocumentsTab({ detail, onChanged }) {
  const c = detail.case;
  const toast = useToast();
  const { data, loading, error, reload } = useApi(`/cases/${c._id}/documents`);
  const [file, setFile] = useState(null);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [inputKey, setInputKey] = useState(0);
  const upload = async (e) => {
    e.preventDefault();
    if (!file) return toast.error('Choose a file to upload');
    if (file.size > MAX_FILE_SIZE) return toast.error('File exceeds 10 MB');
    setBusy(true);
    try {
      const form = new FormData();
      form.append('description', description);
      form.append('document', file);
      await api.post(`/cases/${c._id}/documents`, form);
      toast.success(`${file.name} uploaded`);
      setFile(null);
      setDescription('');
      setInputKey((k) => k + 1);
      onChanged();
    } catch (ex) {
      toast.error(errorMessage(ex));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel title="Case documents" noPad>
      {detail.permissions.canUpload && (
        <FormStrip as="form" onSubmit={upload} className="grid md:grid-cols-[1fr_1.2fr_auto] gap-4 items-start">
          <Field label="File" hint="PDF, JPG, PNG, TXT, DOC, DOCX. Maximum 10 MB.">
            <FileInput key={inputKey} file={file} onChange={setFile} accept={FILE_TYPES} />
          </Field>
          <Field label="Description">
            <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} placeholder="e.g. Seizure memo, site plan" />
          </Field>
          {/* 24px is the height of a field label with its gap. */}
          <Button type="submit" variant="primary" icon={Upload} busy={busy} className="md:mt-[24px]">{busy ? 'Uploading...' : 'Upload'}</Button>
        </FormStrip>
      )}
      {loading ? <Spinner /> : error ? <div className="p-5"><ErrorState message={error} onRetry={reload} /></div> : !data.items.length ? (
        <EmptyState title="No documents on file" />
      ) : (
        <Table>
          <thead><tr><Th>Document</Th><Th>Description</Th><Th>Linked report</Th><Th>Uploaded by</Th><Th>Uploaded</Th><Th align="right">Size</Th><Th className="relative"><span className="sr-only">Download</span></Th></tr></thead>
          <tbody>
            {data.items.map((d) => (
              <Tr key={d._id}>
                <Td className="min-w-[200px] font-bold break-all">{d.originalName}</Td>
                <Td className="min-w-[180px] text-ink-2">{d.description || '-'}</Td>
                <Td className="whitespace-nowrap">{d.progressReport ? `No. ${d.progressReport.reportNumber}` : '-'}</Td>
                <Td className="whitespace-nowrap">{officerName(d.uploadedBy)}</Td>
                <Td className="whitespace-nowrap tabular-nums">{fmtDateTime(d.uploadedAt)}</Td>
                <Td className="text-right tabular-nums whitespace-nowrap">{fmtBytes(d.size)}</Td>
                <Td className="text-right">
                  <Button size="sm" icon={Download} className="-my-1" onClick={() => downloadFile(`/cases/${c._id}/documents/${d._id}/download`, d.originalName).catch(() => toast.error('Download failed'))}>Download</Button>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </Panel>
  );
}
