#!/usr/bin/env python3
"""Resume only the BLASTLINE task after Codex reports a subscription limit."""
import asyncio
import json
import pathlib
import subprocess
import sys

import websockets

CODEX = pathlib.Path.home() / '.local/bin/codex'
THREAD = '01a253d9-2b05-71c3-85da-62f665e4ea7c'
CHECKOUT = pathlib.Path('/tmp/blastline-integration')
WORKSPACE = pathlib.Path('/media/bryan/OptiData1/VS Code/Personal Projects/blastline')
PROMPT = ('Resume the BLASTLINE recovery after the usage limit. Read the latest recovery '
          'checkpoint and draft PR #9 in Sighton-GH/blastline. Use the existing integration '
          'checkout if available, verify the remote head, preserve prior verified work, '
          'and resume the validation and repair loop under the unchanged release mandate. '
          'Use subscription availability only and do not buy or consume paid credits.')


async def inspect():
    working_directory = CHECKOUT if (CHECKOUT / '.git').exists() else WORKSPACE
    socket = pathlib.Path.home() / '.codex/app-server-control/app-server-control.sock'
    async with websockets.unix_connect(str(socket), uri='ws://localhost', max_size=16 * 1024 * 1024) as connection:
        async def request(identifier, method, parameters=None):
            message = {'jsonrpc': '2.0', 'id': identifier, 'method': method}
            if parameters is not None:
                message['params'] = parameters
            await connection.send(json.dumps(message))
            async for line in connection:
                reply = json.loads(line)
                if reply.get('id') == identifier:
                    if 'error' in reply:
                        raise RuntimeError(f'{method} failed: {reply["error"].get("code")}')
                    return reply.get('result', {})
            raise RuntimeError(f'Codex daemon disconnected during {method}')

        await request(1, 'initialize', {'clientInfo': {'name': 'blastline_resume_check', 'title': None, 'version': '1.0'}, 'capabilities': None})
        await connection.send('{"jsonrpc":"2.0","method":"initialized"}')
        thread = (await request(2, 'thread/read', {'threadId': THREAD}))['thread']
        if thread['status']['type'] == 'active':
            return working_directory, 'active'
        turns = (await request(3, 'thread/turns/list', {'threadId': THREAD, 'limit': 1}))['data']
        latest = turns[0] if turns else {}
        error = (latest.get('error') or {}).get('codexErrorInfo')
        if error not in ('usageLimitExceeded', 'rateLimitExceeded'):
            return working_directory, 'no usage-limit interruption'
        limits = (await request(4, 'account/rateLimits/read', {'excludeResetCreditDetails': True, 'supportsLunaReserve': False}))['rateLimits']
        windows = [limits[key] for key in ('primary', 'secondary') if limits.get(key)]
        if not windows or limits.get('spendControlReached') is True:
            return working_directory, 'subscription availability unconfirmed'
        if any(window['usedPercent'] >= 100 for window in windows):
            return working_directory, 'subscription limit still active'
        return working_directory, 'ready to resume'


def main():
    directory, status = asyncio.run(asyncio.wait_for(inspect(), timeout=20))
    print(f'BLASTLINE hourly check: {status}', flush=True)
    if status == 'ready to resume' and '--check-only' not in sys.argv:
        subprocess.run([CODEX, 'queue', '--thread', THREAD, '--message', PROMPT, '--resume'],
                       cwd=directory, check=True, timeout=30)


if __name__ == '__main__':
    main()
