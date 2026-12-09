# integrate.gcalls.co – Deno + Hono. Cloud Run đặt PORT.
FROM denoland/deno:2.9.6
WORKDIR /app
COPY deno.json deno.lock* ./
COPY src ./src
USER deno
RUN deno cache src/main.ts
ENV PORT=8080
EXPOSE 8080
CMD ["run", "--allow-net", "--allow-env", "--allow-read", "--allow-sys", "--cached-only", "src/main.ts"]
