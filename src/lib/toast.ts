import { toast as base, type ExternalToast } from 'sonner';

type Message = Parameters<typeof base.error>[0];

/** sonner's toast, with errors staying up long enough to read. */
export const toast = Object.assign((message: Message, opts?: ExternalToast) => base(message, opts), base, {
  error: (message: Message, opts?: ExternalToast) => base.error(message, { duration: 7000, ...opts }),
});
