export function readHiddenInput(prompt: string): Promise<string> {
  const input = process.stdin
  if (!input.isTTY) {
    return Promise.reject(new Error('Password reset must be run in an interactive terminal.'))
  }

  const previousRawMode = input.isRaw
  process.stdout.write(prompt)
  input.setRawMode(true)
  input.setEncoding('utf8')
  input.resume()

  return new Promise((resolve, reject) => {
    let value = ''
    const cleanup = () => {
      input.off('data', onData)
      input.off('error', onError)
      input.setRawMode(previousRawMode)
      process.stdout.write('\n')
    }
    const onError = (error: Error) => {
      cleanup()
      reject(error)
    }
    const onData = (chunk: string | Buffer) => {
      for (const character of chunk.toString()) {
        if (character === '\u0003' || character === '\u0004') {
          cleanup()
          reject(new Error('Password reset cancelled.'))
          return
        }
        if (character === '\r' || character === '\n') {
          cleanup()
          resolve(value)
          return
        }
        if (character === '\u007f' || character === '\b') {
          if (value.length > 0) {
            value = value.slice(0, -1)
            process.stdout.write('\b \b')
          }
          continue
        }
        if (character >= ' ') {
          value += character
          process.stdout.write('*')
        }
      }
    }

    input.on('data', onData)
    input.once('error', onError)
  })
}
