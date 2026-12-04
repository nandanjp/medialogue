/** POSTs with upload progress, which fetch cannot report. */
export function sendWithProgress(url: string, body: FormData, onProgress: (share: number) => void): Promise<{ status: number; body: unknown }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.responseType = "json";
    xhr.upload.onprogress = (event) => event.lengthComputable && onProgress(event.loaded / event.total);
    xhr.onload = () => resolve({ status: xhr.status, body: xhr.response });
    xhr.onerror = xhr.ontimeout = xhr.onabort = () => reject(new Error("The connection was lost"));
    xhr.send(body);
  });
}
