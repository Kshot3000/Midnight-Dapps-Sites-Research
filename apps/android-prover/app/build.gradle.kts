plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("io.github.takahirom.roborazzi")
}

val useStagedRobolectricSdk = providers.environmentVariable("GITHUB_ACTIONS").orNull == "true"
// Robolectric 4.14.1 uses API 34 to run the tests and API 35 to load compile-time resources.
val robolectricSdkVersions = listOf("14-robolectric-10818077-i7", "15-robolectric-12650502-i7")
val robolectricSdkJars = robolectricSdkVersions.map { version ->
    configurations.detachedConfiguration(
        dependencies.create("org.robolectric:android-all-instrumented:$version@jar")
    )
}
val robolectricSdkDir = layout.buildDirectory.dir("robolectric-sdk")
val stageRobolectricSdk by tasks.registering(Sync::class) {
    from(robolectricSdkJars)
    into(robolectricSdkDir)
}

android {
    namespace = "tech.kshot.midnightprover"
    compileSdk = 35

    defaultConfig {
        applicationId = "tech.kshot.midnightprover"
        minSdk = 26
        targetSdk = 35
        versionCode = 14
        versionName = "0.8.3"
        buildConfigField("boolean", "MAINNET_CANDIDATE", "false")
    }

    // CLAUDE-AP-9: every build signs with the project's committed
    // sideload key (apps/android-prover/keystore/) so release APKs
    // always carry the same certificate and update in place. Before
    // this, CI debug builds used each runner's auto-generated debug
    // key, which drifted between builds (v0.7.0 vs v0.7.1) and forced
    // uninstall-first updates. The key is a public sideload key (see
    // keystore/README.md) — it is NOT a Play Store key.
    signingConfigs {
        create("sideload") {
            storeFile = rootProject.file("keystore/midnight-prover.jks")
            storePassword = "android"
            keyAlias = "midnight-prover"
            keyPassword = "android"
        }
    }

    buildTypes {
        debug {
            signingConfig = signingConfigs.getByName("sideload")
        }
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("sideload")
        }
    }
    buildTypes {
        create("mainnet") {
            initWith(getByName("release"))
            matchingFallbacks += listOf("release")
            applicationIdSuffix = ".mainnet"
            versionNameSuffix = "-mainnet-candidate"
            buildConfigField("boolean", "MAINNET_CANDIDATE", "true")
            signingConfig = null
            isDebuggable = false
        }
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    testOptions {
        unitTests {
            isIncludeAndroidResources = true
            all {
                it.systemProperty("robolectric.pixelCopyRenderMode", "hardware")
                if (useStagedRobolectricSdk) {
                    it.dependsOn(stageRobolectricSdk)
                    it.inputs.dir(robolectricSdkDir)
                    it.systemProperty("robolectric.dependency.dir", robolectricSdkDir.get().asFile.absolutePath)
                }
                // Live proof-server test runs only when PROOF_SERVER_URL is set.
                System.getenv("PROOF_SERVER_URL")?.let { url -> it.environment("PROOF_SERVER_URL", url) }
                it.maxHeapSize = "2g"
            }
        }
    }
    lint {
        abortOnError = true
        warningsAsErrors = false
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.09.00")
    implementation(composeBom)
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.core:core-splashscreen:1.0.1")
    implementation("androidx.activity:activity-compose:1.9.2")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-core")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.4")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.4")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.8.1")
    testImplementation("com.squareup.okhttp3:mockwebserver:4.12.0")
    testImplementation("org.robolectric:robolectric:4.14.1")
    testImplementation("androidx.test:core-ktx:1.6.1")
    testImplementation("androidx.test.ext:junit-ktx:1.2.1")
    testImplementation(composeBom)
    testImplementation("androidx.compose.ui:ui-test-junit4")
    testImplementation("io.github.takahirom.roborazzi:roborazzi:1.32.2")
    testImplementation("io.github.takahirom.roborazzi:roborazzi-compose:1.32.2")
    // Joe nit 6: test-only, so the debug APK has no extra exported activity.
    testImplementation("androidx.compose.ui:ui-test-manifest")
}
