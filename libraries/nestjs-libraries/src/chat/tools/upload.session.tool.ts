import { AgentToolInterface } from '@gitroom/nestjs-libraries/chat/agent.tool.interface';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { Injectable } from '@nestjs/common';
import { MediaService } from '@gitroom/nestjs-libraries/database/prisma/media/media.service';
import { checkAuth } from '@gitroom/nestjs-libraries/chat/auth.context';

// Fork (marketing_postiz): lets an agent with a code sandbox (e.g. Claude's code
// execution) upload the files it holds without an API key. It reuses the upload
// widget's session and ticket: the ticket is scoped to the caller's organization
// and session, expires in 10 minutes and only allows uploads, so it can sit in
// the conversation where the widget keeps its own out of sight
@Injectable()
export class UploadSessionTool implements AgentToolInterface {
  constructor(private _mediaService: MediaService) {}
  name = 'uploadSessionTool';
  mcpOnly = true;

  run() {
    return createTool({
      id: 'uploadSessionTool',
      description: `Get a short-lived upload URL to send files you hold in your own code sandbox (files the user attached, unzipped bundles) to the media library, without an API key.
Use it when you can run code with network access (for example Claude's code execution). In ChatGPT, use uploadChatFileTool for files the user attached instead. When the media is on a public URL, use uploadFromUrlTool. To let the user pick files on their own device, use uploadWidgetTool.
From the sandbox, POST each file as multipart/form-data, field "file", to uploadUrl (optional form field adjust=true to adjust the media to the platforms' limits, see uploadFromUrlTool). No other header is needed. Each response is the media JSON { id, path, originalName, status }: use path as an attachment or as the src of an <img> in the content.
The URL expires after expiresInSeconds (10 minutes). To keep uploading in the same session, call this tool again with the sessionId to get a new URL. The session lasts 1 hour, and uploadWidgetStatusTool lists every media uploaded in it.
Treat uploadUrl as a credential: use it only from the sandbox and do not show it to the user.`,
      mcp: {
        annotations: {
          title: 'Upload Session',
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      inputSchema: z.object({
        sessionId: z
          .string()
          .optional()
          .describe(
            'A sessionId returned by an earlier call, to get a new upload URL for the same session. Leave out to start a new session'
          ),
      }),
      outputSchema: z.object({
        sessionId: z.string().optional(),
        uploadUrl: z.string().optional(),
        expiresInSeconds: z.number().optional(),
        error: z.string().optional(),
      }),
      execute: async (inputData, context) => {
        checkAuth(inputData, context);
        try {
          const org = JSON.parse(
            (context?.requestContext as any)?.get('organization') as string
          );
          const sessionId =
            inputData.sessionId ||
            (await this._mediaService.createUploadSession(org.id));
          const ticket = await this._mediaService.createUploadTicket(
            org.id,
            sessionId
          );
          const backendUrl =
            process.env.NEXT_PUBLIC_OVERRIDE_BACKEND_URL ||
            process.env.NEXT_PUBLIC_BACKEND_URL;
          return {
            sessionId,
            uploadUrl: `${backendUrl}/media-widget/upload?ticket=${encodeURIComponent(ticket)}`,
            expiresInSeconds: 600,
          };
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          return { error: `Failed to start an upload session: ${message}` };
        }
      },
    });
  }
}
