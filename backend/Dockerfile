# Imagen del backend de SportGestor. Se construye desde esta carpeta (backend/):
#   docker build -t sportgestor-backend backend
# Dos etapas: compila con el Maven Wrapper sobre un JDK 25 y ejecuta sobre un JRE 25 mínimo,
# con un usuario sin privilegios (RNF-30).

# ---- Etapa 1: compilación ----
FROM eclipse-temurin:25-jdk AS compilacion
WORKDIR /compilacion

# Primero solo lo que define las dependencias: esta capa se reutiliza mientras no cambie el pom.xml.
COPY .mvn/ .mvn/
COPY mvnw pom.xml ./
RUN chmod +x mvnw && ./mvnw -B -q dependency:go-offline

# Después el código: cambia seguido y solo invalida las capas siguientes.
COPY src/ src/
RUN ./mvnw -B -q package -DskipTests && cp target/backend-*.jar aplicacion.jar

# ---- Etapa 2: ejecución ----
FROM eclipse-temurin:25-jre

# Usuario y grupo fijos, distintos de root (UID/GID 10001).
RUN groupadd --gid 10001 sportgestor \
    && useradd --uid 10001 --gid 10001 --no-create-home --shell /usr/sbin/nologin sportgestor

WORKDIR /aplicacion
COPY --from=compilacion --chown=10001:10001 /compilacion/aplicacion.jar aplicacion.jar

USER 10001:10001
EXPOSE 8080
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75"
ENTRYPOINT ["java", "-jar", "aplicacion.jar"]
