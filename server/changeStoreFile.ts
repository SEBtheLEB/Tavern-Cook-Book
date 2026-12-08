import { randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import {
  isValidAccountId,
  isValidDocumentId,
  isValidProjectId,
  isValidRequestId,
  isValidSha256,
  sortNewestFirst,
  type AccountLink,
  type ChangeCatalogue,
  type ChangeDocumentCollection,
  type ChangeRequest,
  type ChangeState,
  type ChangeStore,
  type RevisedDocument,
  type StoredBlob
} from "./changeRequests.js";

/**
 * A change store in a local folder, for tests and local development.
 *
 *   <dir>/<project>/requests/<id>.json
 *   <dir>/<project>/blobs/<sha256>.bin  +  <sha256>.json  (media type, size)
 *   <dir>/<project>/catalogue.json
 *   <dir>/<project>/art-requests/<id>.json  and  <dir>/<project>/assets/<id>.json
 *   <dir>/account-links/<account id>.json
 *
 * Every write goes to a temporary file first and is then renamed into place, so a reader
 * never sees half a file. Conditional updates are serialised inside this process, which is
 * all a single dev server or test run needs; it is not meant for several servers at once.
 */
export function createFileChangeStore(directory: string): ChangeStore {
  const root = path.resolve(directory);
  let queue: Promise<unknown> = Promise.resolve();

  /** Runs `task` after every earlier write has finished. */
  const serialised = <T>(task: () => Promise<T>): Promise<T> => {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
  };

  const projectDir = (project: string) => {
    if (!isValidProjectId(project)) throw new Error("Invalid project id.");
    return path.join(root, project);
  };
  const requestFile = (project: string, id: string) => {
    if (!isValidRequestId(id)) throw new Error("Invalid change request id.");
    return path.join(projectDir(project), "requests", `${id}.json`);
  };
  const blobFile = (project: string, sha256: string, extension: "bin" | "json") => {
    if (!isValidSha256(sha256)) throw new Error("Invalid SHA-256.");
    return path.join(projectDir(project), "blobs", `${sha256}.${extension}`);
  };
  const documentFile = (project: string, collection: ChangeDocumentCollection, id: string) => {
    if (!isValidDocumentId(collection, id)) throw new Error("Invalid document id.");
    return path.join(projectDir(project), collection, `${id}.json`);
  };
  const linkFile = (accountId: string) => {
    if (!isValidAccountId(accountId)) throw new Error("Invalid account id.");
    return path.join(root, "account-links", `${accountId}.json`);
  };

  return {
    async getRequest(project, id) {
      return readJson<ChangeRequest>(requestFile(project, id));
    },

    async listRequests(project, options: { states?: ChangeState[]; limit: number }) {
      const directoryPath = path.join(projectDir(project), "requests");
      let names: string[];
      try {
        names = await fs.readdir(directoryPath);
      } catch (error) {
        if (isMissing(error)) return [];
        throw error;
      }
      const requests: ChangeRequest[] = [];
      for (const name of names) {
        if (!name.endsWith(".json")) continue;
        const request = await readJson<ChangeRequest>(path.join(directoryPath, name));
        if (!request) continue;
        if (options.states && !options.states.includes(request.state)) continue;
        requests.push(request);
      }
      return sortNewestFirst(requests).slice(0, options.limit);
    },

    insertRequest(request) {
      return serialised(async () => {
        const file = requestFile(request.project, request.id);
        if (await exists(file)) throw new Error("A change request with this id already exists.");
        await writeAtomic(file, JSON.stringify(request, null, 2));
      });
    },

    updateRequest(request, expectedRevision) {
      return serialised(async () => {
        const file = requestFile(request.project, request.id);
        const current = await readJson<ChangeRequest>(file);
        if (!current || current.revision !== expectedRevision) return false;
        await writeAtomic(file, JSON.stringify(request, null, 2));
        return true;
      });
    },

    async hasBlobs(project, sha256s) {
      const present: string[] = [];
      for (const sha256 of sha256s) {
        if (await exists(blobFile(project, sha256, "json"))) present.push(sha256);
      }
      return present;
    },

    putBlob(project, blob) {
      return serialised(async () => {
        const metaFile = blobFile(project, blob.sha256, "json");
        if (await exists(metaFile)) return { existed: true };
        // Bytes first, then the description: a blob counts as stored only once both exist.
        await writeAtomic(blobFile(project, blob.sha256, "bin"), blob.data);
        await writeAtomic(metaFile, JSON.stringify({
          sha256: blob.sha256,
          mediaType: blob.mediaType,
          bytes: blob.data.length,
          createdBy: blob.createdBy,
          createdAt: new Date().toISOString()
        }, null, 2));
        return { existed: false };
      });
    },

    async getBlob(project, sha256): Promise<StoredBlob | null> {
      const meta = await readJson<{ mediaType?: string }>(blobFile(project, sha256, "json"));
      if (!meta) return null;
      try {
        const data = await fs.readFile(blobFile(project, sha256, "bin"));
        return { mediaType: String(meta.mediaType || "application/octet-stream"), data };
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
    },

    async getCatalogue(project) {
      return readJson<ChangeCatalogue>(path.join(projectDir(project), "catalogue.json"));
    },

    putCatalogue(project, catalogue) {
      return serialised(() => writeAtomic(path.join(projectDir(project), "catalogue.json"), JSON.stringify(catalogue, null, 2)));
    },

    async getAccountLink(accountId) {
      return readJson<AccountLink>(linkFile(accountId));
    },

    putAccountLink(link) {
      return serialised(() => writeAtomic(linkFile(link.accountId), JSON.stringify(link, null, 2)));
    },

    deleteAccountLink(accountId) {
      const file = linkFile(accountId);
      return serialised(async () => {
        try {
          await fs.unlink(file);
          return true;
        } catch (error) {
          if (isMissing(error)) return false;
          throw error;
        }
      });
    },

    async listDocuments<T extends RevisedDocument>(project: string, collection: ChangeDocumentCollection, limit: number) {
      const directoryPath = path.join(projectDir(project), collection);
      let names: string[];
      try {
        names = await fs.readdir(directoryPath);
      } catch (error) {
        if (isMissing(error)) return [];
        throw error;
      }
      const documents: T[] = [];
      for (const name of names) {
        if (!name.endsWith(".json")) continue;
        const document = await readJson<T>(path.join(directoryPath, name));
        if (document) documents.push(document);
      }
      return documents
        .sort((left, right) => String(right.updatedAt).localeCompare(String(left.updatedAt)) || right.id.localeCompare(left.id))
        .slice(0, limit);
    },

    async getDocument<T extends RevisedDocument>(project: string, collection: ChangeDocumentCollection, id: string) {
      return readJson<T>(documentFile(project, collection, id));
    },

    putDocument(project, collection, document, expectedRevision) {
      return serialised(async () => {
        const file = documentFile(project, collection, document.id);
        const current = await readJson<RevisedDocument>(file);
        if (expectedRevision === null ? current !== null : !current || current.revision !== expectedRevision) return false;
        await writeAtomic(file, JSON.stringify(document, null, 2));
        return true;
      });
    }
  };
}

async function writeAtomic(file: string, content: string | Buffer) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${randomBytes(6).toString("hex")}.tmp`;
  try {
    await fs.writeFile(temporary, content);
    await fs.rename(temporary, file);
  } catch (error) {
    await fs.rm(temporary, { force: true }).catch(() => undefined);
    throw error;
  }
}

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as T;
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

async function exists(file: string) {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

function isMissing(error: unknown) {
  return Boolean(error) && (error as NodeJS.ErrnoException).code === "ENOENT";
}
