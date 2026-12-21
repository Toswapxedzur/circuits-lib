plugins {
    application
}

application {
    mainClass = "com.minecart.server.dedicated.DedicatedServerMain"
}

// Use the same committed terminal offsets and role names as the browser, without loading libGDX.
tasks.processResources {
    from(rootProject.file("web/src/geometry")) {
        include("metadata.json", "ratings.json")
        into("com/minecart/server/web")
    }
}

tasks.register<JavaExec>("runWeb") {
    group = "application"
    description = "Serve the web editor and its native ngspice WebSocket sessions"
    classpath = sourceSets.main.get().runtimeClasspath
    mainClass = "com.minecart.server.web.WebServer"
    jvmArgs("--enable-native-access=ALL-UNNAMED")
    workingDir = file("data/web")
    doFirst { workingDir.mkdirs() }
    systemProperty("circuitslib.dist", rootProject.file("web/dist").absolutePath)
    systemProperty("circuitslib.web", rootProject.file("web").absolutePath)
}

tasks.test {
    systemProperty("circuitslib.web", rootProject.file("web").absolutePath)
    inputs.files(rootProject.fileTree("web") {
        include("scripts/worldServer.ts", "src/**/*.ts", "src/**/*.json", "package-lock.json")
    })
}

dependencies {
    implementation(project(":core"))
    implementation(project(":protocol"))
    testImplementation(project(":client"))

    // Source: https://mvnrepository.com/artifact/io.netty/netty-common
    implementation("io.netty:netty-common:4.2.12.Final")
    // Source: https://mvnrepository.com/artifact/io.netty/netty-buffer
    implementation("io.netty:netty-buffer:4.2.12.Final")
    // Source: https://mvnrepository.com/artifact/io.netty/netty-codec
    implementation("io.netty:netty-codec:4.2.12.Final")
    implementation("io.netty:netty-codec-http:4.2.12.Final")
    // Source: https://mvnrepository.com/artifact/io.netty/netty-transport
    implementation("io.netty:netty-transport:4.2.12.Final")

    // Logback is the chosen SLF4J implementation for the dedicated server binary.
    // Source: https://mvnrepository.com/artifact/ch.qos.logback/logback-classic
    runtimeOnly("ch.qos.logback:logback-classic:1.5.18")
}
